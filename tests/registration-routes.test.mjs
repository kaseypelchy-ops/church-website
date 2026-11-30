import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { afterEach, beforeEach, test } from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const require = createRequire(import.meta.url);
const nextServer = require("next/server");
const site = "https://church.example.test";
const eventId = "10000000-0000-4000-8000-000000000001";
const registrationId = "20000000-0000-4000-8000-000000000001";
const publicPath = "src/app/api/events/[id]/register/route.ts";
const adminPath = "src/app/api/admin/events/[id]/registrations/route.ts";
const sendPath = "src/app/api/admin/events/[id]/registrations/[registrationId]/confirmation/route.ts";
let previousFetch;

beforeEach(() => {
  previousFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("Outbound network is forbidden in these tests."); };
});
afterEach(() => { globalThis.fetch = previousFetch; });

function request(method, body, origin = site) {
  const headers = { "Content-Type": "application/json" };
  if (origin !== null) headers.Origin = origin;
  return new nextServer.NextRequest(`${site}/api/test`, {
    method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
function context(overrides = {}) {
  return { params: Promise.resolve({ id: eventId, registrationId, ...overrides }) };
}

function harness(path, overrides = {}) {
  const state = {
    token: "admin-test-token", configured: true, createdId: registrationId,
    createError: null, sendResult: "sent", authCalls: 0,
    createCalls: [], sendCalls: [], scheduled: [], ...overrides,
  };
  const route = loadTypeScript(path, {
    "next/server": { ...nextServer, after: (callback) => state.scheduled.push(callback) },
    "@/lib/event-admin": {
      sameOrigin: (req) => {
        try { return new URL(req.headers.get("origin")).origin === req.nextUrl.origin; }
        catch { return false; }
      },
      authorizedToken: async () => { state.authCalls++; return state.token; },
    },
    "@/lib/church-events": {
      publicApiUrl: (path) => new URL(path, "https://database.example.test").toString(),
      publicHeaders: (token) => ({ apikey: "publishable-test-key", Authorization: `Bearer ${token ?? "anonymous-test-key"}`, "Content-Type": "application/json" }),
    },
    "@/lib/registration-email": {
      registrationEmailConfigured: () => state.configured,
      createRegistrationWithConfirmation: async (...args) => {
        state.createCalls.push(args);
        if (state.createError) throw state.createError;
        return state.createdId;
      },
      sendRegistrationConfirmation: async (id) => { state.sendCalls.push(id); return state.sendResult; },
    },
  });
  return { route, state };
}

test("new and duplicate registrations return identical public results; only the new row schedules mail", async (t) => {
  const network = t.mock.method(globalThis, "fetch", async () => assert.fail("The private RPC is substituted in this test"));
  const { route, state } = harness(publicPath);
  const newResponse = await route.POST(request("POST", { name: " Casey Example ", email: " CASEY@EXAMPLE.COM " }), context());
  assert.equal(newResponse.status, 200);
  const newBody = await newResponse.json();
  assert.deepEqual(newBody, { ok: true });
  assert.deepEqual(state.createCalls, [[eventId, "Casey Example", "casey@example.com"]]);
  assert.equal(state.scheduled.length, 1);
  assert.deepEqual(state.sendCalls, [], "Email must wait until after the public response");

  state.createdId = null;
  const duplicateResponse = await route.POST(request("POST", { name: "Different Name", email: "casey@example.com" }), context());
  assert.equal(duplicateResponse.status, newResponse.status);
  assert.deepEqual(await duplicateResponse.json(), newBody);
  assert.equal(state.scheduled.length, 1);
  await state.scheduled[0]();
  assert.deepEqual(state.sendCalls, [registrationId]);
  assert.equal(network.mock.callCount(), 0);
});

test("missing private RPC falls back to the existing idempotent no-email signup", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input, options) => {
    calls.push({ url: new URL(input), options, body: JSON.parse(options.body) });
    return Response.json(null);
  });
  const { route, state } = harness(publicPath, { createError: new Error("PGRST202: function not found") });
  const response = await route.POST(request("POST", { name: "Casey Example", email: "casey@example.com" }), context());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.pathname, "/rest/v1/rpc/register_for_church_event");
  assert.deepEqual(calls[0].body, { p_event_id: eventId, p_name: "Casey Example", p_email: "casey@example.com" });
  assert.equal(calls[0].options.headers.Authorization, "Bearer anonymous-test-key");
  assert.equal(state.scheduled.length, 0);
  assert.equal(state.sendCalls.length, 0);
});

test("disabled confirmation configuration uses only the original signup flow", async (t) => {
  const network = t.mock.method(globalThis, "fetch", async () => Response.json(null));
  const { route, state } = harness(publicPath, { configured: false });
  const response = await route.POST(request("POST", { name: "Casey Example", email: "casey@example.com" }), context());
  assert.equal(response.status, 200);
  assert.equal(network.mock.callCount(), 1);
  assert.equal(state.createCalls.length, 0);
  assert.equal(state.scheduled.length, 0);
});

test("public validation, origin and honeypot prevent registration and email side effects", async (t) => {
  const network = t.mock.method(globalThis, "fetch", async () => assert.fail("Invalid requests must not reach storage"));
  const { route, state } = harness(publicPath);
  assert.equal((await route.POST(request("POST", { name: "Casey Example", email: "casey@example.com" }, "https://other.example.test"), context())).status, 403);
  assert.equal((await route.POST(request("POST", { name: "Casey Example", email: "invalid" }), context())).status, 400);
  assert.equal((await route.POST(request("POST", { name: "Casey Example", email: "casey@example.com" }), context({ id: "invalid-id" }))).status, 400);
  const bot = await route.POST(request("POST", { name: "Casey Example", email: "casey@example.com", website: "spam" }), context());
  assert.equal(bot.status, 200);
  assert.deepEqual(await bot.json(), { ok: true });
  assert.equal(state.createCalls.length, 0);
  assert.equal(state.scheduled.length, 0);
  assert.equal(network.mock.callCount(), 0);
});

test("admin mutations require matching origin and a current authorized session before storage", async (t) => {
  const network = t.mock.method(globalThis, "fetch", async () => assert.fail("Unauthorized mutation must not reach storage"));
  const { route, state } = harness(adminPath, { token: null });
  for (const action of ["details", "cancel", "restore", "attendance"]) {
    const body = { action, registrationId, name: "Casey Example", email: "casey@example.com", attended: true };
    const deniedOrigin = await route.PATCH(request("PATCH", body, "https://other.example.test"), context());
    assert.equal(deniedOrigin.status, 403);
    const unauthorized = await route.PATCH(request("PATCH", body), context());
    assert.equal(unauthorized.status, 401);
    assert.equal(unauthorized.headers.get("Cache-Control"), "private, no-store");
  }
  assert.equal(state.authCalls, 4, "Origin must be checked before authorization");
  assert.equal(network.mock.callCount(), 0);
});

test("admin edits use the event and registration IDs together and report duplicate email conflicts", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input, options) => {
    calls.push({ url: String(input), options, body: JSON.parse(options.body) });
    return Response.json({ code: "23505", message: "private database details" }, { status: 409 });
  });
  const { route } = harness(adminPath);
  const response = await route.PATCH(request("PATCH", {
    action: "details", registrationId, name: " Corrected Name ", email: " CORRECTED@EXAMPLE.COM ",
  }), context());
  assert.equal(response.status, 409);
  assert.match((await response.json()).error, /already registered/);
  assert.deepEqual(calls[0].body, {
    p_event_id: eventId, p_registration_id: registrationId, p_action: "details",
    p_name: "Corrected Name", p_email: "corrected@example.com", p_attended: null,
  });
  assert.equal(calls[0].options.headers.Authorization, "Bearer admin-test-token");
});

test("legacy attendance still works before migration 003 while retaining both ID filters", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input, options) => {
    const url = new URL(input);
    calls.push({ url, options });
    return calls.length === 1
      ? Response.json({ code: "PGRST202" }, { status: 404 })
      : Response.json([{ id: registrationId }]);
  });
  const { route } = harness(adminPath);
  const response = await route.PATCH(request("PATCH", { registrationId, attended: true }), context());
  assert.equal(response.status, 200);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].options.method, "PATCH");
  assert.equal(calls[1].url.searchParams.get("id"), `eq.${registrationId}`);
  assert.equal(calls[1].url.searchParams.get("event_id"), `eq.${eventId}`);
});

test("the private attendee list remains available before migration 003 without exposing email jobs", async (t) => {
  const queries = [];
  t.mock.method(globalThis, "fetch", async (input) => {
    queries.push(new URL(input));
    return queries.length === 1
      ? Response.json({ code: "PGRST200" }, { status: 400 })
      : Response.json([{ id: registrationId, attendee_name: "Casey Example", attendee_email: "casey@example.com", checked_in_at: null, created_at: "2026-01-01T00:00:00Z" }], { headers: { "Content-Range": "0-0/1" } });
  });
  const { route } = harness(adminPath, { configured: false });
  const response = await route.GET(request("GET"), context());
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  const result = await response.json();
  assert.equal(result.managementReady, false);
  assert.equal(result.emailConfigured, false);
  assert.equal(result.registrations.length, 1);
  assert.equal(result.registrations[0].cancelled_at, null);
  assert.equal(result.registrations[0].email_status, null);
  assert.equal(queries[1].searchParams.get("event_id"), `eq.${eventId}`);
  assert.doesNotMatch(queries[1].searchParams.get("select"), /confirmation/);
});

test("admin confirmations reject cross-origin, anonymous and malformed-ID requests before sending", async (t) => {
  const network = t.mock.method(globalThis, "fetch", async () => assert.fail("Denied requests must not access registrations"));
  const { route, state } = harness(sendPath, { token: null });
  assert.equal((await route.POST(request("POST", {}, "https://other.example.test"), context())).status, 403);
  assert.equal((await route.POST(request("POST", {}), context())).status, 401);
  state.token = "admin-test-token";
  assert.equal((await route.POST(request("POST", {}), context({ id: "bad-event" }))).status, 400);
  assert.equal((await route.POST(request("POST", {}), context({ registrationId: "bad-registration" }))).status, 400);
  assert.equal(network.mock.callCount(), 0);
  assert.equal(state.sendCalls.length, 0);
});

test("admin confirmations verify an active registration within the requested event before privileged send", async (t) => {
  const calls = [];
  let found = false;
  t.mock.method(globalThis, "fetch", async (input, options) => {
    calls.push({ url: new URL(input), options });
    return Response.json(found ? [{ id: registrationId, event: { status: "published", starts_at: "2099-01-01T17:00:00Z" } }] : []);
  });
  const { route, state } = harness(sendPath);
  const missing = await route.POST(request("POST", {}), context());
  assert.equal(missing.status, 404);
  assert.equal(state.sendCalls.length, 0);
  found = true;
  const response = await route.POST(request("POST", {}), context());
  assert.equal(response.status, 200);
  assert.match((await response.json()).message, /accepted the message for delivery/);
  assert.deepEqual(state.sendCalls, [registrationId]);
  for (const call of calls) {
    assert.equal(call.url.searchParams.get("event_id"), `eq.${eventId}`);
    assert.equal(call.url.searchParams.get("id"), `eq.${registrationId}`);
    assert.equal(call.url.searchParams.get("cancelled_at"), "is.null");
    assert.equal(call.options.headers.Authorization, "Bearer admin-test-token");
  }
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
});

test("past and draft events cannot send confirmations and receive a specific explanation", async (t) => {
  let event = { status: "draft", starts_at: "2099-01-01T17:00:00Z" };
  t.mock.method(globalThis, "fetch", async () => Response.json([{ id: registrationId, event }]));
  const { route, state } = harness(sendPath);
  for (const candidate of [event, { status: "published", starts_at: "2020-01-01T17:00:00Z" }]) {
    event = candidate;
    const response = await route.POST(request("POST", {}), context());
    assert.equal(response.status, 409);
    assert.match((await response.json()).error, /upcoming, published/);
  }
  assert.equal(state.sendCalls.length, 0);
});

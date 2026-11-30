import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { afterEach, beforeEach, test } from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const require = createRequire(import.meta.url);
const { NextRequest } = require("next/server");
const eventId = "10000000-0000-4000-8000-000000000001";
let previousFetch;

beforeEach(() => {
  previousFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("Outbound network is forbidden in these tests."); };
});
afterEach(() => { globalThis.fetch = previousFetch; });

function harness(token = "admin-test-token") {
  const state = { authCalls: 0 };
  const route = loadTypeScript("src/app/api/admin/events/[id]/registrations/route.ts", {
    "@/lib/event-admin": {
      authorizedToken: async () => { state.authCalls++; return token; },
      sameOrigin: () => true,
    },
    "@/lib/church-events": {
      publicApiUrl: (path) => new URL(path, "https://database.example.test").toString(),
      publicHeaders: (accessToken) => ({ apikey: "publishable-test-key", Authorization: `Bearer ${accessToken}` }),
    },
    "@/lib/registration-email": { registrationEmailConfigured: () => false },
  });
  return {
    state,
    get: (id = eventId) => route.GET(new NextRequest(`https://church.example.test/api/admin/events/${id}/registrations`), {
      params: Promise.resolve({ id }),
    }),
  };
}

function registration(index) {
  return {
    id: `20000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    attendee_name: `Attendee ${index + 1}`,
    attendee_email: `attendee${index + 1}@example.com`,
    checked_in_at: index === 0 ? "2026-01-02T18:00:00Z" : null,
    created_at: "2026-01-01T00:00:00Z",
    cancelled_at: index === 1 ? "2026-01-02T17:00:00Z" : null,
    confirmation: index === 0 ? [{ status: "sent", sent_at: "2026-01-01T00:01:00Z", provider_payload: "private" }] : null,
  };
}

function pageResponse(rows, offset, total) {
  return Response.json(rows, { headers: {
    "Content-Range": rows.length ? `${offset}-${offset + rows.length - 1}/${total}` : `*/${total}`,
  } });
}

test("attendee lists fetch every page beyond 1,000 rows with the same event and administrator scope", async (t) => {
  const rows = Array.from({ length: 1007 }, (_, index) => registration(index));
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input, options) => {
    const url = new URL(input);
    const offset = Number(url.searchParams.get("offset"));
    calls.push({ url, options });
    assert.equal(url.pathname, "/rest/v1/event_registrations");
    assert.equal(url.searchParams.get("event_id"), `eq.${eventId}`);
    assert.equal(url.searchParams.get("order"), "created_at.asc,id.asc");
    assert.equal(url.searchParams.get("limit"), "1000");
    assert.equal(options.headers.get("Authorization"), "Bearer admin-test-token");
    assert.equal(options.headers.get("Prefer"), "count=exact");
    assert.equal(options.cache, "no-store");
    return pageResponse(rows.slice(offset, offset + 1000), offset, rows.length);
  });
  const response = await harness().get();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  const result = await response.json();
  assert.deepEqual(calls.map((call) => call.url.searchParams.get("offset")), ["0", "1000"]);
  assert.equal(result.registrations.length, 1007);
  assert.equal(result.registrations.at(-1).id, rows.at(-1).id);
  assert.equal(result.registrations[0].email_status, "sent");
  assert.equal(result.registrations[0].confirmation_sent_at, "2026-01-01T00:01:00Z");
  assert.doesNotMatch(JSON.stringify(result), /provider_payload|private/);
  assert.equal(result.managementReady, true);
  assert.equal(result.emailConfigured, false);
});

test("a smaller server row cap does not masquerade as the final page", async (t) => {
  const rows = Array.from({ length: 501 }, (_, index) => registration(index));
  const offsets = [];
  t.mock.method(globalThis, "fetch", async (input) => {
    const offset = Number(new URL(input).searchParams.get("offset"));
    offsets.push(offset);
    return pageResponse(rows.slice(offset, offset + 250), offset, rows.length);
  });
  const response = await harness().get();
  assert.equal(response.status, 200);
  assert.equal((await response.json()).registrations.length, 501);
  assert.deepEqual(offsets, [0, 250, 500]);
});

test("an exact page boundary and an empty event stop at the verified total", async (t) => {
  for (const total of [1000, 0]) {
    await t.test(`${total} registrations`, async (subtest) => {
      const rows = Array.from({ length: total }, (_, index) => registration(index));
      const network = subtest.mock.method(globalThis, "fetch", async () => pageResponse(rows, 0, total));
      const response = await harness().get();
      assert.equal(response.status, 200);
      assert.equal((await response.json()).registrations.length, total);
      assert.equal(network.mock.callCount(), 1);
    });
  }
});

test("legacy fallback is paginated completely without repeatedly requesting the missing schema", async (t) => {
  const rows = Array.from({ length: 1002 }, (_, index) => {
    const { cancelled_at, confirmation, ...legacy } = registration(index);
    void cancelled_at; void confirmation;
    return legacy;
  });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(input);
    calls.push(url);
    if (url.searchParams.get("select").includes("confirmation")) return Response.json({ code: "PGRST200" }, { status: 400 });
    const offset = Number(url.searchParams.get("offset"));
    return pageResponse(rows.slice(offset, offset + 1000), offset, rows.length);
  });
  const response = await harness().get();
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.managementReady, false);
  assert.equal(result.registrations.length, 1002);
  assert.equal(result.registrations.at(-1).cancelled_at, null);
  assert.equal(result.registrations[0].email_status, null);
  assert.deepEqual(calls.map((url) => url.searchParams.get("offset")), ["0", "0", "1000"]);
  assert.doesNotMatch(calls[2].searchParams.get("select"), /cancelled_at|confirmation/);
});

test("a failed later page returns an error instead of a partial list, including session expiry", async (t) => {
  for (const upstreamStatus of [503, 401]) {
    await t.test(`upstream ${upstreamStatus}`, async (subtest) => {
      let calls = 0;
      subtest.mock.method(globalThis, "fetch", async () => {
        calls++;
        return calls === 1 ? pageResponse([registration(0)], 0, 2)
          : Response.json({ message: "private database detail" }, { status: upstreamStatus });
      });
      const response = await harness().get();
      assert.equal(response.status, upstreamStatus);
      const result = await response.json();
      assert.equal(result.registrations, undefined);
      assert.doesNotMatch(result.error, /private database detail/);
      assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    });
  }
});

test("malformed range metadata and rows fail closed instead of enabling an incomplete export", async (t) => {
  const cases = [
    ["missing range", () => Response.json([registration(0)])],
    ["unknown total", () => Response.json([registration(0)], { headers: { "Content-Range": "0-0/*" } })],
    ["wrong offset", () => pageResponse([registration(0)], 1, 2)],
    ["mismatched row count", () => Response.json([registration(0)], { headers: { "Content-Range": "0-1/2" } })],
    ["premature empty page", () => pageResponse([], 0, 2)],
    ["invalid row", () => pageResponse([{ ...registration(0), attendee_email: null }], 0, 1)],
    ["invalid body", () => Response.json({ registrations: [] }, { headers: { "Content-Range": "*/0" } })],
  ];
  for (const [label, response] of cases) {
    await t.test(label, async (subtest) => {
      subtest.mock.method(globalThis, "fetch", async () => response());
      const result = await harness().get();
      assert.equal(result.status, 503);
      assert.equal((await result.json()).registrations, undefined);
    });
  }
});

test("changing totals or repeated registrations require a fresh load", async (t) => {
  for (const kind of ["changed total", "duplicate row"]) {
    await t.test(kind, async (subtest) => {
      let calls = 0;
      subtest.mock.method(globalThis, "fetch", async () => {
        calls++;
        if (calls === 1) return pageResponse([registration(0)], 0, 2);
        return kind === "changed total" ? pageResponse([registration(1)], 1, 3) : pageResponse([registration(0)], 1, 2);
      });
      const response = await harness().get();
      assert.equal(response.status, 409);
      const result = await response.json();
      assert.match(result.error, /Refresh/);
      assert.equal(result.registrations, undefined);
      assert.equal(calls, 2);
    });
  }
});

test("invalid event IDs and unauthenticated requests never fetch attendee pages", async (t) => {
  const network = t.mock.method(globalThis, "fetch", async () => assert.fail("Denied requests must not reach storage"));
  const anonymous = harness(null);
  const response = await anonymous.get();
  assert.equal(response.status, 401);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  const invalid = harness();
  assert.equal((await invalid.get("invalid-event")).status, 400);
  assert.equal(invalid.state.authCalls, 0);
  assert.equal(network.mock.callCount(), 0);
});

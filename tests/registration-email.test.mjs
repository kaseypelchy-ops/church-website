import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const config = {
  REGISTRATION_EMAIL_ENABLED: "true",
  VERCEL_ENV: "production",
  RESEND_API_KEY: "re_test_only",
  REGISTRATION_EMAIL_FROM: "Salt & Light <events@example.org>",
  REGISTRATION_EMAIL_REPLY_TO: "office@example.org",
  SUPABASE_SECRET_KEY: "sb_secret_test_only",
  SUPABASE_SERVICE_ROLE_KEY: undefined,
  NEXT_PUBLIC_SUPABASE_URL: "https://database.example.test",
  SITE_URL: "https://church.example.test",
};
let previousEnv;
let previousFetch;

beforeEach(() => {
  previousEnv = Object.fromEntries(Object.keys(config).map((key) => [key, process.env[key]]));
  for (const [key, value] of Object.entries(config)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  previousFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("Outbound network is forbidden in these tests."); };
});
afterEach(() => {
  for (const [key, value] of Object.entries(previousEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  globalThis.fetch = previousFetch;
});

const registrationId = "10000000-0000-4000-8000-000000000001";
const eventId = "20000000-0000-4000-8000-000000000001";
const snapshot = {
  registration_id: registrationId, event_id: eventId,
  attendee_name: "Casey Example", attendee_email: "casey@example.com",
  title: "Community Supper", starts_at: "2030-12-01T15:00:00Z",
  ends_at: "2030-12-01T17:00:00Z", location: "Fellowship Hall",
};
const savedPayload = {
  from: "Original sender <original@example.org>", to: ["casey@example.com"],
  subject: "Original confirmation", text: "Original event details", html: "<p>Original event details</p>",
};

function emailModule() {
  return loadTypeScript("src/lib/registration-email.ts", { "server-only": {} });
}

function workflow(t, { stored = null, prepared = undefined, providerStatus = 200,
  providerBody = { id: "resend-test-message" }, providerError = null, finishStatus = 200 } = {}) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input, options) => {
    const url = new URL(input);
    const body = JSON.parse(options.body);
    calls.push({ url, options, body });
    if (url.host === "api.resend.com") {
      if (providerError) throw providerError;
      return Response.json(providerBody, { status: providerStatus });
    }
    if (url.pathname.endsWith("/claim_registration_confirmation")) {
      return Response.json({ job_id: "job-123", claim_token: "lease-123", snapshot, payload: stored });
    }
    if (url.pathname.endsWith("/prepare_registration_confirmation")) {
      return Response.json(prepared === undefined ? body.p_payload : prepared);
    }
    if (url.pathname.endsWith("/finish_registration_confirmation")) {
      return Response.json(finishStatus === 200 ? null : { code: "temporary_failure" }, { status: finishStatus });
    }
    assert.fail(`Unexpected network target: ${url}`);
  });
  return calls;
}

test("confirmation sending stays off when disabled, incomplete, or on Vercel preview", async (t) => {
  const { registrationEmailConfigured, sendRegistrationConfirmation } = emailModule();
  const network = t.mock.method(globalThis, "fetch", async () => assert.fail("No network request should occur"));
  delete process.env.REGISTRATION_EMAIL_ENABLED;
  assert.equal(registrationEmailConfigured(), false);
  assert.equal(await sendRegistrationConfirmation(registrationId), "unavailable");
  process.env.REGISTRATION_EMAIL_ENABLED = "true";
  process.env.VERCEL_ENV = "preview";
  assert.equal(registrationEmailConfigured(), false);
  assert.equal(await sendRegistrationConfirmation(registrationId), "unavailable");
  process.env.VERCEL_ENV = "production";
  delete process.env.RESEND_API_KEY;
  assert.equal(registrationEmailConfigured(), false);
  assert.equal(await sendRegistrationConfirmation(registrationId), "unavailable");
  assert.equal(network.mock.callCount(), 0);
});

test("retries send the exact persisted payload with the same idempotency key", async (t) => {
  const { sendRegistrationConfirmation } = emailModule();
  const calls = workflow(t, { stored: savedPayload });
  assert.equal(await sendRegistrationConfirmation(registrationId), "sent");
  process.env.REGISTRATION_EMAIL_FROM = "Changed sender <changed@example.org>";
  process.env.SITE_URL = "https://changed.example.test";
  assert.equal(await sendRegistrationConfirmation(registrationId), "sent");
  const providerCalls = calls.filter((call) => call.url.host === "api.resend.com");
  assert.equal(providerCalls.length, 2);
  for (const call of providerCalls) {
    assert.deepEqual(call.body, savedPayload);
    assert.equal(call.options.headers["Idempotency-Key"], "registration-confirmation/job-123");
    assert.equal(call.options.headers.Authorization, "Bearer re_test_only");
  }
  const finishes = calls.filter((call) => call.url.pathname.endsWith("/finish_registration_confirmation"));
  assert.equal(finishes.length, 2);
  assert.ok(finishes.every((call) => call.body.p_provider_message_id === "resend-test-message" && call.body.p_error === null));
});

test("a job moved to review during preparation makes no provider or finish request", async (t) => {
  const calls = workflow(t, { prepared: null });
  assert.equal(await emailModule().sendRegistrationConfirmation(registrationId), "unchanged");
  assert.equal(calls.length, 2);
  assert.ok(calls.every((call) => call.url.host === "database.example.test"));
});

test("an already sent or currently claimed job is not sent again", async (t) => {
  const network = t.mock.method(globalThis, "fetch", async (input) => {
    assert.ok(String(input).endsWith("/claim_registration_confirmation"));
    return Response.json(null);
  });
  assert.equal(await emailModule().sendRegistrationConfirmation(registrationId), "unchanged");
  assert.equal(network.mock.callCount(), 1);
});

for (const [status, category] of [[403, "provider_rejected"], [429, "provider_unavailable"], [503, "provider_unavailable"]]) {
  test(`provider HTTP ${status} preserves the registration and records ${category}`, async (t) => {
    const calls = workflow(t, { providerStatus: status, providerBody: { message: "provider test failure" } });
    assert.equal(await emailModule().sendRegistrationConfirmation(registrationId), "failed");
    assert.equal(calls.at(-1).body.p_provider_message_id, null);
    assert.equal(calls.at(-1).body.p_error, category);
  });
}

test("an ambiguous network timeout records delivery_unknown without logging attendee data", async (t) => {
  const calls = workflow(t, { providerError: new Error("Simulated timeout") });
  const logs = t.mock.method(console, "error", () => {});
  assert.equal(await emailModule().sendRegistrationConfirmation(registrationId), "failed");
  assert.equal(calls.at(-1).body.p_error, "delivery_unknown");
  assert.equal(calls.at(-1).body.p_provider_message_id, null);
  assert.equal(logs.mock.callCount(), 0);
});

test("provider acceptance followed by failed persistence returns unknown and does not resend", async (t) => {
  const calls = workflow(t, { finishStatus: 503 });
  const logs = t.mock.method(console, "error", () => {});
  assert.equal(await emailModule().sendRegistrationConfirmation(registrationId), "unknown");
  assert.equal(calls.filter((call) => call.url.host === "api.resend.com").length, 1);
  assert.equal(calls.at(-1).body.p_provider_message_id, "resend-test-message");
  assert.equal(logs.mock.callCount(), 1);
  assert.equal(JSON.stringify(logs.mock.calls).includes("casey@example.com"), false);
  assert.equal(JSON.stringify(logs.mock.calls).includes("re_test_only"), false);
});

test("Supabase secret and legacy JWT credentials use the appropriate request headers", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input, options) => {
    calls.push({ input: String(input), options });
    return Response.json(registrationId);
  });
  const { createRegistrationWithConfirmation } = emailModule();
  await createRegistrationWithConfirmation(eventId, "Casey Example", "casey@example.com");
  assert.equal(calls[0].options.headers.apikey, "sb_secret_test_only");
  assert.equal(calls[0].options.headers.Authorization, undefined);
  delete process.env.SUPABASE_SECRET_KEY;
  process.env.SUPABASE_SERVICE_ROLE_KEY = "eyJ_test_only_legacy_jwt";
  await createRegistrationWithConfirmation(eventId, "Casey Example", "casey@example.com");
  assert.equal(calls[1].options.headers.apikey, "eyJ_test_only_legacy_jwt");
  assert.equal(calls[1].options.headers.Authorization, "Bearer eyJ_test_only_legacy_jwt");
});

test("confirmation content escapes untrusted HTML and shows the church's Eastern event time", () => {
  const { buildConfirmation } = loadTypeScript("src/lib/registration-confirmation.ts");
  const result = buildConfirmation({ ...snapshot,
    attendee_name: '<img src=x onerror="alert(1)">', title: "Supper & Music\r\nBcc: attacker@example.test",
    location: "<script>alert('location')</script>",
  }, { from: config.REGISTRATION_EMAIL_FROM, replyTo: config.REGISTRATION_EMAIL_REPLY_TO, siteUrl: config.SITE_URL });
  assert.equal(result.to.length, 1);
  assert.equal(result.to[0], snapshot.attendee_email);
  assert.equal(result.reply_to, "office@example.org");
  assert.equal(/[\r\n]/.test(result.subject), false);
  assert.ok(!result.html.includes("<img"));
  assert.ok(!result.html.includes("<script>"));
  assert.ok(result.html.includes("&lt;img"));
  assert.ok(result.html.includes("Supper &amp; Music"));
  assert.match(result.text, /10:00 AM EST/);
  assert.match(result.text, /12:00 PM EST/);
  assert.ok(result.text.includes(`https://church.example.test/events/${eventId}`));
  assert.ok(result.text.includes("Reply to this email"));
});

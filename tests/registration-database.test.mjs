import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

// These tests run actual PostgreSQL migrations, grants, RLS, functions, and triggers
// in an isolated in-memory database. They never connect to the church's database.
const db = new PGlite();
const eventId = "10000000-0000-4000-8000-000000000001";
const otherEventId = "10000000-0000-4000-8000-000000000002";
const adminId = "20000000-0000-4000-8000-000000000001";
const memberId = "20000000-0000-4000-8000-000000000002";
let migration;
let historicalId;

async function query(sql, values = []) {
  return (await db.query(sql, values)).rows;
}

async function asRole(role, userId, callback) {
  assert.ok(["anon", "authenticated", "service_role"].includes(role));
  await db.exec(`set role ${role}`);
  try {
    await query("select set_config('request.jwt.claim.sub', $1, false)", [userId ?? ""]);
    return await callback();
  } finally {
    await db.exec("reset role");
    await query("select set_config('request.jwt.claim.sub', '', false)");
  }
}

async function seed() {
  await db.exec("truncate public.church_events cascade; truncate public.event_admins; truncate auth.users cascade;");
  await query("insert into auth.users (id) values ($1), ($2)", [adminId, memberId]);
  await query("insert into public.event_admins (user_id) values ($1)", [adminId]);
  await query(`insert into public.church_events (id,title,location,starts_at,status,registration_enabled)
    values ($1,'Community supper','Fellowship Hall',now() + interval '7 days','published',true),
      ($2,'Other event','Sanctuary',now() + interval '8 days','published',true)`, [eventId, otherEventId]);
}

async function register(name = "Casey Example", email = "casey@example.com", id = eventId) {
  return asRole("service_role", null, async () => {
    const rows = await query("select public.register_for_church_event_with_confirmation($1,$2,$3) as id", [id, name, email]);
    return rows[0].id;
  });
}

async function manage(id, action, options = {}) {
  return asRole("authenticated", adminId, () => query(
    "select public.manage_event_registration($1,$2,$3,$4,$5,$6)",
    [options.eventId ?? eventId, id, action, options.name ?? null, options.email ?? null, options.attended ?? null],
  ));
}

async function claim(id) {
  return asRole("service_role", null, async () =>
    (await query("select public.claim_registration_confirmation($1) as claim", [id]))[0].claim);
}

async function prepare(job, payload) {
  return asRole("service_role", null, async () =>
    (await query("select public.prepare_registration_confirmation($1,$2,$3::jsonb) as payload",
      [job.job_id, job.claim_token, JSON.stringify(payload)]))[0].payload);
}

async function finish(job, providerId = null, error = null) {
  return asRole("service_role", null, () => query(
    "select public.finish_registration_confirmation($1,$2,$3,$4)", [job.job_id, job.claim_token, providerId, error]));
}

function message(to = "casey@example.com") {
  return { from: "Church <events@example.org>", to: [to], subject: "Your event registration", text: "See you at supper.", html: "<p>See you at supper.</p>" };
}

before(async () => {
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema public, auth to anon, authenticated, service_role;
  `);
  const initial = await readFile(new URL("../supabase/migrations/001_church_events.sql", import.meta.url), "utf8");
  // PGlite does not bundle pgcrypto; PostgreSQL's built-in gen_random_uuid is available.
  // This is the only test-only migration adjustment. Production SQL is read unchanged below.
  await db.exec(initial.replace("create extension if not exists pgcrypto;", ""));
  await db.exec(await readFile(new URL("../supabase/migrations/002_event_registrations.sql", import.meta.url), "utf8"));
  await seed();
  historicalId = (await query(`insert into public.event_registrations (event_id, attendee_name, attendee_email)
    values ($1, 'Existing Attendee', 'existing@example.com') returning id`, [eventId]))[0].id;
  migration = await readFile(new URL("../supabase/migrations/003_registration_management_and_email.sql", import.meta.url), "utf8");
  await db.exec(migration);
  await db.exec(migration);
});

after(async () => { await db.close(); });

test("migration reruns preserve existing attendees without queuing historical mail", async () => {
  assert.equal((await query("select count(*)::int as n from public.event_registrations"))[0].n, 1);
  assert.equal((await query("select count(*)::int as n from public.registration_confirmation_emails"))[0].n, 0);
  const claimed = await claim(historicalId);
  assert.equal(claimed.snapshot.attendee_email, "existing@example.com");
  assert.equal(claimed.payload, null);
  await db.exec(migration);
  assert.equal((await query("select count(*)::int as n from public.registration_confirmation_emails"))[0].n, 1);
});

test("anonymous and ordinary authenticated users cannot read attendees or claim confirmations", async () => {
  await seed();
  await asRole("anon", null, async () => {
    const response = await query("select public.register_for_church_event($1,$2,$3) as result", [eventId, "Casey Example", "casey@example.com"]);
    assert.ok(response[0].result === "" || response[0].result === null);
    await assert.rejects(query("select * from public.event_registrations"), { code: "42501" });
    await assert.rejects(query("select * from public.registration_confirmation_emails"), { code: "42501" });
    await assert.rejects(query("select public.register_for_church_event_with_confirmation($1,$2,$3)", [eventId, "Casey Example", "casey@example.com"]), { code: "42501" });
    await assert.rejects(query("select public.claim_registration_confirmation($1)", [eventId]), { code: "42501" });
    await assert.rejects(query("select public.registration_confirmation_snapshot($1)", [eventId]), { code: "42501" });
  });
  const id = (await query("select id from public.event_registrations"))[0].id;
  await asRole("authenticated", memberId, async () => {
    assert.equal((await query("select * from public.event_registrations")).length, 0);
    assert.equal((await query("select * from public.registration_confirmation_emails")).length, 0);
    await assert.rejects(query("select public.manage_event_registration($1,$2,'cancel')", [eventId, id]), { code: "42501" });
    await assert.rejects(query("select public.claim_registration_confirmation($1)", [id]), { code: "42501" });
    await assert.rejects(query("update public.registration_confirmation_emails set status = 'sent'"), { code: "42501" });
  });
  await asRole("authenticated", adminId, async () => {
    assert.equal((await query("select * from public.event_registrations")).length, 1);
    assert.equal((await query("select * from public.registration_confirmation_emails")).length, 1);
    await assert.rejects(query("select public.claim_registration_confirmation($1)", [id]), { code: "42501" });
  });
});

test("new signup and outbox are atomic, normalized and idempotent", async () => {
  await seed();
  const id = await register("  Casey Example  ", " CASEY@example.com ");
  assert.match(id, /^[0-9a-f-]{36}$/);
  assert.equal(await register("Different Person", "casey@EXAMPLE.com"), null);
  assert.equal((await query("select attendee_name,attendee_email from public.event_registrations"))[0].attendee_name, "Casey Example");
  assert.equal((await query("select count(*)::int as n from public.registration_confirmation_emails"))[0].n, 1);
  await assert.rejects(register("X", "short@example.com"), { code: "22023" });
  await assert.rejects(register("Casey Example", "not-an-email"), { code: "22023" });
  await query("update public.church_events set status = 'draft' where id = $1", [otherEventId]);
  await assert.rejects(register("Draft Signup", "draft@example.com", otherEventId), { code: "22023" });
  await query("update public.church_events set status = 'published', registration_enabled = false where id = $1", [otherEventId]);
  await assert.rejects(register("Closed Signup", "closed@example.com", otherEventId), { code: "22023" });
  await query("update public.church_events set registration_enabled = true, starts_at = now() - interval '1 minute' where id = $1", [otherEventId]);
  await assert.rejects(register("Past Signup", "past@example.com", otherEventId), { code: "22023" });
  assert.equal((await query("select count(*)::int as n from public.event_registrations"))[0].n, 1);
});

test("cancellation clears attendance and duplicate public signup cannot restore or change the record", async () => {
  await seed();
  const id = await register();
  await manage(id, "attendance", { attended: true });
  await manage(id, "cancel");
  await asRole("anon", null, () => query("select public.register_for_church_event($1,$2,$3)", [eventId, "Replacement Name", "CASEY@example.com"]));
  let row = (await query("select * from public.event_registrations where id = $1", [id]))[0];
  assert.ok(row.cancelled_at);
  assert.equal(row.checked_in_at, null);
  assert.equal(row.attendee_name, "Casey Example");
  assert.equal((await query("select status from public.registration_confirmation_emails"))[0].status, "cancelled");
  assert.equal(await claim(id), null);
  await assert.rejects(manage(id, "attendance", { attended: true }), { code: "22023" });
  await asRole("authenticated", adminId, () => assert.rejects(query("update public.event_registrations set checked_in_at = now() where id = $1", [id]), { code: "22023" }));
  await manage(id, "restore");
  row = (await query("select * from public.event_registrations where id = $1", [id]))[0];
  assert.equal(row.cancelled_at, null);
  assert.equal(row.checked_in_at, null);
  assert.equal((await query("select status from public.registration_confirmation_emails"))[0].status, "pending");
  await manage(id, "attendance", { attended: true });
  assert.ok((await query("select checked_in_at from public.event_registrations where id = $1", [id]))[0].checked_in_at);
});

test("editing validates scope and duplicate emails, and a changed recipient gets a fresh unsent job", async () => {
  await seed();
  const id = await register();
  await register("Second Person", "second@example.com");
  const originalJob = (await query("select id from public.registration_confirmation_emails where registration_id = $1", [id]))[0].id;
  await assert.rejects(manage(id, "details", { name: "Changed Name", email: "SECOND@example.com" }), { code: "23505" });
  assert.equal((await query("select attendee_name from public.event_registrations where id = $1", [id]))[0].attendee_name, "Casey Example");
  assert.equal((await query("select id from public.registration_confirmation_emails where registration_id = $1", [id]))[0].id, originalJob);
  await assert.rejects(manage(id, "details", { name: "Bad Email", email: "invalid" }), { code: "22023" });
  await assert.rejects(manage(id, "cancel", { eventId: otherEventId }), { code: "P0002" });
  await manage(id, "details", { name: " Correct Name ", email: " CORRECT@example.com " });
  const correctedJob = (await query("select * from public.registration_confirmation_emails where registration_id = $1", [id]))[0];
  assert.notEqual(correctedJob.id, originalJob);
  assert.equal(correctedJob.status, "pending");
  assert.equal(correctedJob.snapshot.attendee_name, "Correct Name");
  assert.equal(correctedJob.snapshot.attendee_email, "correct@example.com");
  const claimed = await claim(id);
  await prepare(claimed, message("correct@example.com"));
  await finish(claimed, "provider-id-1");
  await manage(id, "details", { name: "Corrected Spelling", email: "correct@example.com" });
  const sentJob = (await query("select * from public.registration_confirmation_emails where registration_id = $1", [id]))[0];
  assert.equal(sentJob.id, correctedJob.id);
  assert.equal(sentJob.status, "sent");
  assert.equal(sentJob.provider_message_id, "provider-id-1");
  await manage(id, "cancel");
  await manage(id, "restore");
  assert.equal(await claim(id), null);
});

test("claims exclude concurrent sends, freeze retry payloads and never regress a sent job", async () => {
  await seed();
  const id = await register();
  const first = await claim(id);
  assert.ok(first.claim_token);
  assert.equal(await claim(id), null);
  await assert.rejects(manage(id, "cancel"), { code: "P0001" });
  await assert.rejects(manage(id, "details", { name: "Changed Name", email: "changed@example.com" }), { code: "P0001" });
  await assert.rejects(prepare(first, message("wrong@example.com")), { code: "22023" });
  const payload = message();
  assert.deepEqual(await prepare(first, payload), payload);
  await finish(first, null, "provider_unavailable");
  await query("update public.church_events set title = 'Revised title' where id = $1", [eventId]);
  const retry = await claim(id);
  assert.equal(retry.job_id, first.job_id);
  assert.notEqual(retry.claim_token, first.claim_token);
  assert.equal(retry.snapshot.title, "Community supper");
  assert.deepEqual(await prepare(retry, { ...payload, subject: "Changed by later code" }), payload);
  await finish(first, "stale-provider-id");
  assert.equal((await query("select status from public.registration_confirmation_emails"))[0].status, "sending");
  await finish(retry, "provider-id-2");
  await finish(retry, null, "delivery_unknown");
  const job = (await query("select * from public.registration_confirmation_emails"))[0];
  assert.equal(job.status, "sent");
  assert.equal(job.provider_message_id, "provider-id-2");
  assert.equal(job.attempts, 2);
  assert.equal(await claim(id), null);
});

test("expired leases are recoverable, but uncertain sends past the dedup window require review", async () => {
  await seed();
  const id = await register();
  const first = await claim(id);
  await query("update public.registration_confirmation_emails set claimed_at = now() - interval '3 minutes'");
  const second = await claim(id);
  assert.notEqual(second.claim_token, first.claim_token);
  await assert.rejects(prepare(first, message()), { code: "P0001" });
  await prepare(second, message());
  await query("update public.registration_confirmation_emails set claimed_at = now() - interval '24 hours', first_attempt_at = now() - interval '24 hours'");
  assert.equal(await claim(id), null);
  let job = (await query("select * from public.registration_confirmation_emails"))[0];
  assert.equal(job.status, "review");
  assert.equal(job.last_error, "delivery_unknown");
  await finish(second, "too-late-provider-id");
  job = (await query("select * from public.registration_confirmation_emails"))[0];
  assert.equal(job.status, "review");
  assert.equal(await claim(id), null);
});

test("direct admin updates retain identity, email normalization and cancellation invariants", async () => {
  await seed();
  const id = await register();
  await asRole("authenticated", adminId, async () => {
    await assert.rejects(query("update public.event_registrations set event_id = $1 where id = $2", [otherEventId, id]), { code: "22023" });
    await query("update public.event_registrations set attendee_email = 'NEW@example.com ', checked_in_at = now() where id = $1", [id]);
    await query("update public.event_registrations set cancelled_at = now() where id = $1", [id]);
  });
  const row = (await query("select * from public.event_registrations where id = $1", [id]))[0];
  assert.equal(row.attendee_email, "new@example.com");
  assert.equal(row.checked_in_at, null);
  assert.ok(row.cancelled_at);
});

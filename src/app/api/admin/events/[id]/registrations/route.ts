import { NextRequest, NextResponse } from "next/server";
import { authorizedToken, sameOrigin } from "@/lib/event-admin";
import { publicApiUrl, publicHeaders } from "@/lib/church-events";
import { registrationEmailConfigured } from "@/lib/registration-email";
import { registrationDetails, REGISTRATION_UUID } from "@/lib/registration-validation";

type Context = { params: Promise<{ id: string }> };
const legacyFields = "id,attendee_name,attendee_email,checked_in_at,created_at";
const noStore = { "Cache-Control": "private, no-store" };
const schemaErrors = new Set(["42703", "42P01", "PGRST200", "PGRST202", "PGRST204", "PGRST205"]);

function json(data: unknown, status = 200) { return NextResponse.json(data, { status, headers: noStore }); }

function storageError(status: number, code?: string) {
  if (code === "23505") return json({ error: "That email is already registered for this event. Check active and cancelled registrations." }, 409);
  if (code === "P0002") return json({ error: "This registration no longer exists for this event." }, 404);
  if (code === "P0001") return json({ error: "This registration cannot be changed right now. A confirmation may be sending; refresh and try again shortly." }, 409);
  if (code === "22023" || code === "23514") return json({ error: "Check the attendee details and registration status." }, 400);
  if (schemaErrors.has(code ?? "")) return json({ error: "Registration management needs database migration 003. Existing registrations are still saved." }, 503);
  return json({ error: "Registration storage is temporarily unavailable. Please try again." }, status === 401 || status === 403 ? 401 : 503);
}

type StoredRegistration = {
  id: string; attendee_name: string; attendee_email: string; checked_in_at: string | null;
  created_at: string; cancelled_at?: string | null;
  confirmation?: { status: string; sent_at: string | null } | { status: string; sent_at: string | null }[] | null;
};

function isStoredRegistration(value: unknown): value is StoredRegistration {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === "string" && REGISTRATION_UUID.test(row.id)
    && typeof row.attendee_name === "string" && typeof row.attendee_email === "string"
    && typeof row.created_at === "string" && Number.isFinite(Date.parse(row.created_at))
    && (row.checked_in_at === null || (typeof row.checked_in_at === "string" && Number.isFinite(Date.parse(row.checked_in_at))))
    && (row.cancelled_at === undefined || row.cancelled_at === null || (typeof row.cancelled_at === "string" && Number.isFinite(Date.parse(row.cancelled_at))));
}

export async function GET(request: NextRequest, context: Context) {
  const { id } = await context.params;
  if (!REGISTRATION_UUID.test(id)) return json({ error: "Invalid event ID." }, 400);
  const token = await authorizedToken(request);
  if (!token) return json({ error: "Your administrator session has ended. Please sign in again." }, 401);
  const endpoint = publicApiUrl("/rest/v1/event_registrations");
  if (!endpoint) return storageError(503);
  const query = new URL(endpoint);
  query.searchParams.set("event_id", `eq.${id}`);
  query.searchParams.set("order", "created_at.asc,id.asc");
  query.searchParams.set("select", `${legacyFields},cancelled_at,confirmation:registration_confirmation_emails(status,sent_at)`);
  query.searchParams.set("limit", "1000");
  try {
    const headers = new Headers(publicHeaders(token));
    headers.set("Prefer", "count=exact");
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(25_000)]);
    const rows: StoredRegistration[] = [];
    const seen = new Set<string>();
    let total: number | undefined;
    let managementReady = true;
    while (true) {
      query.searchParams.set("offset", String(rows.length));
      const response = await fetch(query, { headers, cache: "no-store", signal });
      const data = await response.json().catch(() => null);
      if (!response.ok && rows.length === 0 && managementReady && schemaErrors.has(data?.code)) {
        // Rollout can precede the SQL migration without hiding the current attendee list.
        managementReady = false;
        query.searchParams.set("select", legacyFields);
        continue;
      }
      if (!response.ok || !Array.isArray(data)) return storageError(response.status, data?.code);

      // A short page can mean the project's row cap, not the end of the list.
      // Require the exact total so check-in search and CSV never silently omit a page.
      const range = response.headers.get("Content-Range")?.match(/^(?:(\d+)-(\d+)|\*)\/(\d+)$/);
      if (!range) return storageError(503);
      const pageTotal = Number(range[3]);
      if (!Number.isSafeInteger(pageTotal) || pageTotal < 0 || data.length > 1000) return storageError(503);
      if (total !== undefined && total !== pageTotal) {
        return json({ error: "Registrations changed while loading. Refresh and try again." }, 409);
      }
      total = pageTotal;
      if (data.length === 0) {
        if (range[1] !== undefined || total !== rows.length) return storageError(503);
        break;
      }
      if (Number(range[1]) !== rows.length || Number(range[2]) !== rows.length + data.length - 1
        || rows.length + data.length > total || !data.every(isStoredRegistration)) return storageError(503);
      for (const row of data) {
        if (seen.has(row.id)) return json({ error: "Registrations changed while loading. Refresh and try again." }, 409);
        seen.add(row.id);
        rows.push(row);
      }
      if (rows.length === total) break;
    }
    const registrations = rows.map((row) => {
      const confirmation = Array.isArray(row.confirmation) ? row.confirmation[0] : row.confirmation;
      return {
        id: row.id, attendee_name: row.attendee_name, attendee_email: row.attendee_email,
        checked_in_at: row.checked_in_at, created_at: row.created_at,
        cancelled_at: row.cancelled_at ?? null, email_status: confirmation?.status ?? null,
        confirmation_sent_at: confirmation?.sent_at ?? null,
      };
    });
    return json({ registrations, managementReady, emailConfigured: registrationEmailConfigured() });
  } catch { return storageError(503); }
}

export async function PATCH(request: NextRequest, context: Context) {
  if (!sameOrigin(request)) return json({ error: "Invalid origin." }, 403);
  const { id } = await context.params;
  if (!REGISTRATION_UUID.test(id)) return json({ error: "Invalid event ID." }, 400);
  const token = await authorizedToken(request);
  if (!token) return json({ error: "Your administrator session has ended. Please sign in again." }, 401);
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Invalid registration request." }, 400);
  const item = body as Record<string, unknown>;
  const action = item.action ?? (typeof item.attended === "boolean" ? "attendance" : "");
  if (typeof item.registrationId !== "string" || !REGISTRATION_UUID.test(item.registrationId)
    || typeof action !== "string" || !["attendance", "details", "cancel", "restore"].includes(action)) return json({ error: "Invalid registration request." }, 400);
  const details = action === "details" ? registrationDetails(item) : null;
  if ((action === "details" && !details) || (action === "attendance" && typeof item.attended !== "boolean")) {
    return json({ error: "Enter a valid attendee name and email address." }, 400);
  }
  const endpoint = publicApiUrl("/rest/v1/rpc/manage_event_registration");
  if (!endpoint) return storageError(503);
  try {
    const response = await fetch(endpoint, {
      method: "POST", headers: publicHeaders(token), cache: "no-store", signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({ p_event_id: id, p_registration_id: item.registrationId, p_action: action,
        p_name: details?.name ?? null, p_email: details?.email ?? null,
        p_attended: action === "attendance" ? item.attended : null }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok && schemaErrors.has(data?.code) && action === "attendance") {
      // Keep the original check-in feature usable until migration 003 is applied.
      const legacy = publicApiUrl(`/rest/v1/event_registrations?id=eq.${item.registrationId}&event_id=eq.${id}`);
      if (!legacy) return storageError(503);
      const legacyResponse = await fetch(legacy, {
        method: "PATCH", headers: { ...publicHeaders(token), Prefer: "return=representation" },
        body: JSON.stringify({ checked_in_at: item.attended ? new Date().toISOString() : null }),
        cache: "no-store", signal: AbortSignal.timeout(10_000),
      });
      const rows = await legacyResponse.json().catch(() => null);
      if (!legacyResponse.ok) return storageError(legacyResponse.status, rows?.code);
      if (!Array.isArray(rows) || !rows.length) return storageError(404, "P0002");
      return json({ ok: true });
    }
    if (!response.ok) return storageError(response.status, data?.code);
    return json({ ok: true });
  } catch { return storageError(503); }
}

import { NextRequest, NextResponse } from "next/server";
import { authorizedToken, sameOrigin } from "@/lib/event-admin";
import { publicApiUrl, publicHeaders } from "@/lib/church-events";
import type { InquiryStatus } from "@/lib/inquiries";
const privateHeaders = { "Cache-Control": "private, no-store" };
const statuses = new Set<InquiryStatus>(["new", "in_progress", "resolved"]);
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: privateHeaders });
export async function GET(request: NextRequest) {
 const token = await authorizedToken(request);
 if (!token) return fail("Administrator sign-in required.", 401);
 const base = publicApiUrl("/rest/v1/church_inquiries");
 if (!base) return fail("Inquiries are unavailable.", 503);
 const endpoint = new URL(base);
 endpoint.searchParams.set("select", "id,full_name,email,subject,message,status,staff_notes,created_at,updated_at");
 endpoint.searchParams.set("order", "created_at.desc,id.desc");
 endpoint.searchParams.set("limit", "1000");
 try {
  const response = await fetch(endpoint, { headers: publicHeaders(token), cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (!response.ok) return fail("Unable to load inquiries. Check database setup.", 503);
  const data: unknown = await response.json();
  if (!Array.isArray(data)) return fail("Unable to load inquiries.", 503);
  return NextResponse.json(data, { headers: privateHeaders });
 } catch { return fail("Unable to load inquiries.", 503); }
}
export async function PATCH(request: NextRequest) {
 if (!sameOrigin(request)) return fail("Invalid request origin.", 403);
 const token = await authorizedToken(request);
 if (!token) return fail("Administrator sign-in required.", 401);
 const body: unknown = await request.json().catch(() => null);
 if (!body || typeof body !== "object" || Array.isArray(body)) return fail("Invalid update.", 400);
 const item = body as Record<string, unknown>;
 if (typeof item.id !== "string" || !idPattern.test(item.id) || typeof item.status !== "string"
  || !statuses.has(item.status as InquiryStatus) || typeof item.staff_notes !== "string" || item.staff_notes.length > 5000) return fail("Invalid status or notes.", 400);
 const base = publicApiUrl("/rest/v1/church_inquiries");
 if (!base) return fail("Inquiries are unavailable.", 503);
 const endpoint = new URL(base);
 endpoint.searchParams.set("id", "eq." + item.id);
 endpoint.searchParams.set("select", "id,status,staff_notes,updated_at");
 try {
  const response = await fetch(endpoint, { method: "PATCH", headers: { ...publicHeaders(token), Prefer: "return=representation" },
   body: JSON.stringify({ status: item.status, staff_notes: item.staff_notes }), cache: "no-store", signal: AbortSignal.timeout(10000) });
  if (!response.ok) return fail("Unable to save inquiry. Check administrator permissions.", 503);
  const data: unknown = await response.json();
  if (!Array.isArray(data) || data.length !== 1) return fail("Inquiry not found or not permitted.", 404);
  return NextResponse.json({ ok: true }, { headers: privateHeaders });
 } catch { return fail("Unable to save inquiry.", 503); }
}

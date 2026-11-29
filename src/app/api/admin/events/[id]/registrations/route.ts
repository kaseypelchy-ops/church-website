import { NextRequest, NextResponse } from "next/server";
import { authorizedToken, authFailure, sameOrigin, forwardEventRequest } from "@/lib/event-admin";

type Context = { params: Promise<{ id: string }> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest, context: Context) {
  const { id } = await context.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Invalid event ID." }, { status: 400 });
  const token = await authorizedToken(request);
  if (!token) return authFailure();
  return forwardEventRequest(`/rest/v1/event_registrations?select=id,attendee_name,attendee_email,checked_in_at,created_at&event_id=eq.${id}&order=created_at.asc`, "GET", token);
}

export async function PATCH(request: NextRequest, context: Context) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  const { id } = await context.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Invalid event ID." }, { status: 400 });
  const token = await authorizedToken(request);
  if (!token) return authFailure();
  const body = await request.json().catch(() => null) as { registrationId?: string; attended?: boolean } | null;
  if (!body || typeof body.registrationId !== "string" || !UUID.test(body.registrationId) || typeof body.attended !== "boolean") {
    return NextResponse.json({ error: "Invalid check-in request." }, { status: 400 });
  }
  return forwardEventRequest(
    `/rest/v1/event_registrations?id=eq.${body.registrationId}&event_id=eq.${id}`,
    "PATCH", token, { checked_in_at: body.attended ? new Date().toISOString() : null },
  );
}

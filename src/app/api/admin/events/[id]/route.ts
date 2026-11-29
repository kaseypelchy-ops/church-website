import { NextRequest, NextResponse } from "next/server";
import { authFailure, authorizedToken, forwardEventRequest, sameOrigin, validateEvent } from "@/lib/event-admin";

type Context = { params: Promise<{ id: string }> };
function validId(id: string) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id); }
export async function PATCH(request: NextRequest, context: Context) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  const { id } = await context.params;
  if (!validId(id)) return NextResponse.json({ error: "Invalid event ID." }, { status: 400 });
  const token = await authorizedToken(request);
  if (!token) return authFailure();
  const event = validateEvent(await request.json().catch(() => null));
  if (event.error) return NextResponse.json({ error: event.error }, { status: 400 });
  return forwardEventRequest(`/rest/v1/church_events?id=eq.${id}`, "PATCH", token, event.value);
}
export async function DELETE(request: NextRequest, context: Context) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  const { id } = await context.params;
  if (!validId(id)) return NextResponse.json({ error: "Invalid event ID." }, { status: 400 });
  const token = await authorizedToken(request);
  if (!token) return authFailure();
  return forwardEventRequest(`/rest/v1/church_events?id=eq.${id}`, "DELETE", token);
}

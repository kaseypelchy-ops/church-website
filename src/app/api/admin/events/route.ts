import { NextRequest, NextResponse } from "next/server";
import { authFailure, authorizedToken, forwardEventRequest, sameOrigin, validateEvent } from "@/lib/event-admin";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const token = await authorizedToken(request);
  if (!token) return authFailure();
  return forwardEventRequest("/rest/v1/church_events?select=*&order=starts_at.asc", "GET", token);
}
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  const token = await authorizedToken(request);
  if (!token) return authFailure();
  const event = validateEvent(await request.json().catch(() => null));
  if (event.error) return NextResponse.json({ error: event.error }, { status: 400 });
  return forwardEventRequest("/rest/v1/church_events", "POST", token, event.value);
}

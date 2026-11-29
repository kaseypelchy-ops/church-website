import { NextRequest, NextResponse } from "next/server";
import { authFailure, authorizedToken, forwardEventRequest, sameOrigin, validateEvent } from "@/lib/event-admin";
import { generateRecurringEvents } from "@/lib/recurrence";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  const token = await authorizedToken(request);
  if (!token) return authFailure();
  const input = await request.json().catch(() => null) as unknown;
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return NextResponse.json({ error: "Invalid recurrence request." }, { status: 400 });
  }
  const data = input as Record<string, unknown>;
  const checked = validateEvent(data.event);
  if (checked.error || !checked.value) return NextResponse.json({ error: checked.error ?? "Invalid event." }, { status: 400 });
  if (data.frequency !== "weekly" && data.frequency !== "monthly") {
    return NextResponse.json({ error: "Choose weekly or monthly recurrence." }, { status: 400 });
  }
  if (typeof data.count !== "number" || !Number.isInteger(data.count) || data.count < 2 || data.count > 52) {
    return NextResponse.json({ error: "Choose between 2 and 52 occurrences." }, { status: 400 });
  }
  try {
    const occurrences = generateRecurringEvents(checked.value, data.frequency, data.count);
    // One PostgREST bulk INSERT: all occurrences succeed or none are created.
    return forwardEventRequest("/rest/v1/church_events", "POST", token, occurrences);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to schedule recurring events." }, { status: 400 });
  }
}

import { after, NextRequest, NextResponse } from "next/server";
import { publicApiUrl, publicHeaders } from "@/lib/church-events";
import { sameOrigin } from "@/lib/event-admin";
import { createRegistrationWithConfirmation, registrationEmailConfigured, sendRegistrationConfirmation } from "@/lib/registration-email";
import { registrationDetails, REGISTRATION_UUID } from "@/lib/registration-validation";

type Context = { params: Promise<{ id: string }> };
export const maxDuration = 60;

export async function POST(request: NextRequest, context: Context) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const { id } = await context.params;
  if (!REGISTRATION_UUID.test(id)) return NextResponse.json({ error: "Invalid event." }, { status: 400 });
  const input: unknown = await request.json().catch(() => null);
  if (!input || typeof input !== "object" || Array.isArray(input)) return NextResponse.json({ error: "Invalid registration." }, { status: 400 });
  // Honeypot adds a spam signal without exposing the reason in the public response.
  if ((input as Record<string, unknown>).website) return NextResponse.json({ ok: true });
  const details = registrationDetails(input);
  if (!details) return NextResponse.json({ error: "Enter a valid name and email address." }, { status: 400 });

  if (registrationEmailConfigured()) {
    try {
      const registrationId = await createRegistrationWithConfirmation(id, details.name, details.email);
      if (registrationId && REGISTRATION_UUID.test(registrationId)) {
        after(async () => { await sendRegistrationConfirmation(registrationId); });
      }
      // New and duplicate registrations deliberately have identical public responses.
      return NextResponse.json({ ok: true });
    } catch {
      // A missing migration or unavailable email credential must not prevent the original signup flow.
      // The anonymous RPC is also idempotent if the first request committed but its response was lost.
    }
  }

  const endpoint = publicApiUrl("/rest/v1/rpc/register_for_church_event");
  if (!endpoint) return NextResponse.json({ error: "Registration is temporarily unavailable." }, { status: 503 });
  try {
    const response = await fetch(endpoint, {
      method: "POST", headers: publicHeaders(),
      body: JSON.stringify({ p_event_id: id, p_name: details.name, p_email: details.email }),
      cache: "no-store", signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      const invalid = response.status === 400;
      return NextResponse.json({ error: invalid ? "Registration is unavailable for this event, or the information is invalid." : "Registration is temporarily unavailable." }, { status: invalid ? 400 : 503 });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Registration is temporarily unavailable." }, { status: 503 });
  }
}

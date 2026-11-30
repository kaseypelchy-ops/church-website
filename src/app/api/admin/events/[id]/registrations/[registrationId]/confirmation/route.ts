import { NextRequest, NextResponse } from "next/server";
import { authorizedToken, sameOrigin } from "@/lib/event-admin";
import { publicApiUrl, publicHeaders } from "@/lib/church-events";
import { registrationEmailConfigured, sendRegistrationConfirmation } from "@/lib/registration-email";
import { REGISTRATION_UUID } from "@/lib/registration-validation";

type Context = { params: Promise<{ id: string; registrationId: string }> };
export const maxDuration = 60;
const headers = { "Cache-Control": "private, no-store" };
function json(data: unknown, status = 200) { return NextResponse.json(data, { status, headers }); }

export async function POST(request: NextRequest, context: Context) {
  if (!sameOrigin(request)) return json({ error: "Invalid origin." }, 403);
  const { id, registrationId } = await context.params;
  if (!REGISTRATION_UUID.test(id) || !REGISTRATION_UUID.test(registrationId)) return json({ error: "Invalid registration." }, 400);
  const token = await authorizedToken(request);
  if (!token) return json({ error: "Your administrator session has ended. Please sign in again." }, 401);
  if (!registrationEmailConfigured()) return json({ error: "Confirmation emails have not been enabled for this site." }, 503);
  const endpoint = publicApiUrl(`/rest/v1/event_registrations?select=id,event:church_events(status,starts_at)&event_id=eq.${id}&id=eq.${registrationId}&cancelled_at=is.null`);
  if (!endpoint) return json({ error: "Registration storage is unavailable." }, 503);
  try {
    // Verify both IDs with the administrator's session before using any server credential.
    const response = await fetch(endpoint, { headers: publicHeaders(token), cache: "no-store", signal: AbortSignal.timeout(10_000) });
    const rows = await response.json().catch(() => null);
    if (!response.ok) return json({ error: "Unable to check this registration. Confirm migration 003 has been applied." }, 503);
    if (!Array.isArray(rows) || !rows.length) return json({ error: "No active registration was found for this event." }, 404);
    const event = rows[0].event;
    if (!event || event.status !== "published" || !Number.isFinite(Date.parse(event.starts_at)) || Date.parse(event.starts_at) <= Date.now()) {
      return json({ error: "Confirmations can only be sent for upcoming, published events." }, 409);
    }
    const result = await sendRegistrationConfirmation(registrationId);
    if (result === "sent") return json({ message: "Confirmation sent. Resend has accepted the message for delivery." });
    if (result === "unchanged") return json({ message: "No new email was sent. It may already be sent, still sending, need review, or belong to a closed event. Refresh the registration status." });
    if (result === "unknown") return json({ error: "The email status could not be saved. Check Resend before retrying; your registration is unchanged." }, 503);
    return json({ error: "The confirmation could not be sent. The registration is still saved. Check email settings and try again." }, 503);
  } catch { return json({ error: "Email is temporarily unavailable. The registration is still saved." }, 503); }
}

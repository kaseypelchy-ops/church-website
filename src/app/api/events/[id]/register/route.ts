import { NextRequest, NextResponse } from "next/server";
import { publicApiUrl, publicHeaders } from "@/lib/church-events";

type Context = { params: Promise<{ id: string }> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest, context: Context) {
  const origin = request.headers.get("origin");
  let validOrigin = false;
  try { validOrigin = Boolean(origin && new URL(origin).origin === request.nextUrl.origin); } catch { validOrigin = false; }
  if (!validOrigin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const { id } = await context.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Invalid event." }, { status: 400 });
  const input = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!input || Array.isArray(input)) return NextResponse.json({ error: "Invalid registration." }, { status: 400 });
  // Honeypot is an additional spam signal, not a substitute for platform rate limiting.
  if (input.website) return NextResponse.json({ ok: true });
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const email = typeof input.email === "string" ? input.email.trim() : "";
  if (name.length < 2 || name.length > 120 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid name and email address." }, { status: 400 });
  }
  const endpoint = publicApiUrl("/rest/v1/rpc/register_for_church_event");
  if (!endpoint) return NextResponse.json({ error: "Registration is temporarily unavailable." }, { status: 503 });
  try {
    const response = await fetch(endpoint, {
      method: "POST", headers: publicHeaders(),
      body: JSON.stringify({ p_event_id: id, p_name: name, p_email: email }),
      cache: "no-store",
    });
    if (!response.ok) {
      // Keep database detail out of public responses.
      return NextResponse.json({ error: response.status === 400 ? "Registration is unavailable for this event, or the information is invalid." : "Registration is temporarily unavailable." }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Registration is temporarily unavailable." }, { status: 503 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { sameOrigin } from "@/lib/event-admin";
import { publicApiUrl, publicHeaders } from "@/lib/church-events";
import { validateInquiry } from "@/lib/inquiries";
const noStore = { "Cache-Control": "no-store" };
export async function POST(request: NextRequest) {
 if (!sameOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403, headers: noStore });
 if (Number(request.headers.get("content-length") ?? 0) > 12000) return NextResponse.json({ error: "Message is too large." }, { status: 413, headers: noStore });
 const body: unknown = await request.json().catch(() => null);
 if (body && typeof body === "object" && !Array.isArray(body) && (body as Record<string, unknown>).website) {
  return NextResponse.json({ ok: true }, { headers: noStore }); // Honeypot: don't signal to bots.
 }
 const details = validateInquiry(body);
 if (!details) return NextResponse.json({ error: "Please check your name, email, subject, and message." }, { status: 400, headers: noStore });
 const endpoint = publicApiUrl("/rest/v1/church_inquiries");
 if (!endpoint) return NextResponse.json({ error: "Contact submissions are not configured yet." }, { status: 503, headers: noStore });
 try {
  const response = await fetch(endpoint, { method: "POST", headers: { ...publicHeaders(), Prefer: "return=minimal" },
   body: JSON.stringify(details), cache: "no-store", signal: AbortSignal.timeout(10000) });
  if (!response.ok) return NextResponse.json({ error: "Unable to save your message right now. Please try again." }, { status: 503, headers: noStore });
  return NextResponse.json({ ok: true }, { headers: noStore });
 } catch {
  return NextResponse.json({ error: "Unable to save your message right now. Please try again." }, { status: 503, headers: noStore });
 }
}

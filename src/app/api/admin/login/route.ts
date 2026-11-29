import { NextRequest, NextResponse } from "next/server";
import { ACCESS_COOKIE, sameOrigin, authorizedToken } from "@/lib/event-admin";
import { publicApiUrl, publicHeaders, supabaseConfigured } from "@/lib/church-events";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  if (!supabaseConfigured()) return NextResponse.json({ error: "Event management needs database configuration." }, { status: 503 });
  const input = await request.json().catch(() => ({})) as { email?: string; password?: string };
  if (typeof input.email !== "string" || typeof input.password !== "string" || input.email.length > 320 || input.password.length > 1024) {
    return NextResponse.json({ error: "Enter a valid email and password." }, { status: 400 });
  }
  const endpoint = publicApiUrl("/auth/v1/token?grant_type=password");
  if (!endpoint) return NextResponse.json({ error: "Database unavailable." }, { status: 503 });
  const response = await fetch(endpoint, {
    method: "POST",
    headers: publicHeaders(),
    body: JSON.stringify({ email: input.email, password: input.password }),
    cache: "no-store",
  });
  if (!response.ok) return NextResponse.json({ error: "Invalid credentials or account not approved." }, { status: 401 });
  const session = await response.json() as { access_token?: string; expires_in?: number };
  if (!session.access_token) return NextResponse.json({ error: "Unable to sign in." }, { status: 401 });
  const output = NextResponse.json({ ok: true });
  output.cookies.set(ACCESS_COOKIE, session.access_token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/api/admin", maxAge: Math.min(session.expires_in ?? 3600, 3600) });
  // Confirm the user is in the allowlisted event_admins table before accepting login.
  const check = new NextRequest(request.url, { headers: { cookie: `${ACCESS_COOKIE}=${session.access_token}` } });
  if (!(await authorizedToken(check))) return NextResponse.json({ error: "This account is not approved as an event administrator." }, { status: 403 });
  return output;
}

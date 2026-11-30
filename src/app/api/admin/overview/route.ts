import { NextRequest, NextResponse } from "next/server";
import { authorizedToken } from "@/lib/event-admin";
import { publicApiUrl, publicHeaders } from "@/lib/church-events";

const privateHeaders = { "Cache-Control": "private, no-store" };
type Summary = { upcomingEvents: number; activeRegistrations: number; newInquiries: number; openVolunteers: number; upcoming: { id: string; title: string; starts_at: string; location: string }[]; };
const unavailable = (status = 503) => NextResponse.json({ error: status === 401 ? "Administrator sign-in required." : "Dashboard data is temporarily unavailable." }, { status, headers: privateHeaders });
async function count(table: string, token: string, filters: Record<string,string> = {}) {
 const endpoint = publicApiUrl("/rest/v1/" + table);
 if (!endpoint) throw new Error("Database unavailable");
 const url = new URL(endpoint);
 url.searchParams.set("select", "id");
 url.searchParams.set("limit", "0");
 for (const [key,value] of Object.entries(filters)) url.searchParams.set(key,value);
 const response = await fetch(url, { headers: { ...publicHeaders(token), Prefer: "count=exact" }, cache: "no-store", signal: AbortSignal.timeout(12000) });
 if (!response.ok) throw new Error("Count request failed");
 const header = response.headers.get("Content-Range");
 const match = header?.match(/\/(\d+)$/);
 if (!match) throw new Error("Count unavailable");
 const value = Number(match[1]);
 if (!Number.isSafeInteger(value)) throw new Error("Invalid count");
 return value;
}
export async function GET(request: NextRequest) {
 const token = await authorizedToken(request);
 if (!token) return unavailable(401);
 try {
  const now = new Date().toISOString();
  const [upcomingEvents, activeRegistrations, newInquiries, openVolunteers] = await Promise.all([
   count("church_events", token, { status: "eq.published", starts_at: "gte." + now }),
   count("event_registrations", token, { cancelled_at: "is.null" }),
   count("church_inquiries", token, { status: "eq.new" }),
   count("volunteer_interests", token, { status: "in.(new,contacted)" })
  ]);
  const base = publicApiUrl("/rest/v1/church_events");
  if (!base) return unavailable();
  const url = new URL(base);
  url.searchParams.set("select","id,title,starts_at,location");
  url.searchParams.set("status","eq.published");
  url.searchParams.set("starts_at","gte." + now);
  url.searchParams.set("order","starts_at.asc");
  url.searchParams.set("limit","5");
  const response = await fetch(url, { headers: publicHeaders(token), cache:"no-store", signal:AbortSignal.timeout(12000) });
  if (!response.ok) return unavailable();
  const upcoming: unknown = await response.json();
  if (!Array.isArray(upcoming)) return unavailable();
  const summary: Summary = { upcomingEvents, activeRegistrations, newInquiries, openVolunteers, upcoming };
  return NextResponse.json(summary,{headers:privateHeaders});
 } catch { return unavailable(); }
}

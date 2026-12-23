import { NextRequest, NextResponse } from "next/server";
import { publicApiUrl, publicHeaders, supabaseConfigured } from "@/lib/church-events";

import {allowed,routePermission,validRoleList,rolesFor,type OfficeAccess} from "@/lib/church-office-access";

export const ACCESS_COOKIE = "salt_event_access";

export function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === request.nextUrl.host && new URL(origin).protocol === request.nextUrl.protocol;
  } catch {
    return false;
  }
}

export async function officeSession(request: NextRequest): Promise<{token:string;access:OfficeAccess}|null> {
  const token=request.cookies.get(ACCESS_COOKIE)?.value;
  if(!token||!supabaseConfigured())return null;
  const endpoint=publicApiUrl("/auth/v1/user");
  if(!endpoint)return null;
  try{
    const response=await fetch(endpoint,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(10000)});
    if(!response.ok)return null;
    const user=await response.json() as {id?:string};
    if(!user.id)return null;
    const base=publicApiUrl("/rest/v1/church_office_access");
    if(!base)return null;
    const url=new URL(base);url.searchParams.set("select","user_id,display_name,role,additional_roles,active,pastoral_test_access");url.searchParams.set("user_id","eq."+user.id);url.searchParams.set("limit","1");
    const res=await fetch(url,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(10000)});
    if(!res.ok)return null;
    const rows=await res.json() as OfficeAccess[];
    const access=rows[0];
    return access?.user_id===user.id&&access.active===true&&validRoleList(rolesFor(access))?{token,access}:null;
  }catch{return null;}
}
export async function authorizedToken(request:NextRequest):Promise<string|null>{
  const session=await officeSession(request);const permission=routePermission(request.nextUrl.pathname,request.method);
  // Sunday preparation can reuse public events/announcements; RLS still filters drafts.
  const sundayLookup=request.method==="GET"&&["/api/admin/events","/api/admin/announcements"].includes(request.nextUrl.pathname)&&allowed(session?.access??null,"sunday");
  return session&&permission&&(allowed(session.access,permission)||sundayLookup)?session.token:null;
}

export function authFailure() {
  return NextResponse.json({ error: "Not authorized. Sign in as a church event administrator." }, { status: 401 });
}

export async function forwardEventRequest(path: string, method: "GET" | "POST" | "PATCH" | "DELETE", token: string, body?: unknown) {
  const endpoint = publicApiUrl(path);
  if (!endpoint) return NextResponse.json({ error: "Event database is not configured." }, { status: 503 });
  const response = await fetch(endpoint, {
    method,
    headers: Object.assign({}, publicHeaders(token), { Prefer: "return=representation" }),
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    console.error("Event admin storage error:", response.status);
    return NextResponse.json({ error: "Unable to save event. Check your permissions and fields." }, { status: response.status });
  }
  return NextResponse.json(result ?? [], { status: 200 });
}

export function validateEvent(input: unknown): { value?: Record<string, unknown>; error?: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { error: "Invalid event data." };
  const item = input as Record<string, unknown>;
  const title = typeof item.title === "string" ? item.title.trim() : "";
  const description = typeof item.description === "string" ? item.description.trim() : "";
  const category = typeof item.category === "string" ? item.category.trim() : "";
  const location = typeof item.location === "string" ? item.location.trim() : "";
  if (!title || title.length > 150 || description.length > 5000 || category.length > 80 || location.length > 200) return { error: "Check the event title and field lengths." };
  if (typeof item.starts_at !== "string" || !Number.isFinite(Date.parse(item.starts_at))) return { error: "A valid start date is required." };
  const starts = new Date(item.starts_at);
  const ends = item.ends_at && typeof item.ends_at === "string" && Number.isFinite(Date.parse(item.ends_at)) ? new Date(item.ends_at) : null;
  if (item.ends_at && !ends) return { error: "The end date is invalid." };
  if (ends && ends <= starts) return { error: "End time must follow start time." };
  if (item.status !== "draft" && item.status !== "published") return { error: "Invalid publication status." };
  let registration: string | null = null;
  if (item.registration_url) {
    if (typeof item.registration_url !== "string" || item.registration_url.length > 500) return { error: "Invalid registration URL." };
    try {
      const parsed = new URL(item.registration_url);
      if (parsed.protocol !== "https:") return { error: "Registration links must use HTTPS." };
      registration = parsed.toString();
    } catch { return { error: "Enter a valid HTTPS registration link." }; }
  }
  if (typeof item.registration_enabled !== "boolean") return { error: "Invalid registration option." };
  if (item.registration_enabled && registration) return { error: "Use on-site registration or an external link, not both." };
  return { value: { title, description, category, location, starts_at: starts.toISOString(), ends_at: ends?.toISOString() ?? null, status: item.status, registration_url: registration, registration_enabled: item.registration_enabled } };
}


import { connection } from "next/server";

export type ChurchEvent = {
  id: string;
  title: string;
  description: string;
  category: string;
  location: string;
  starts_at: string;
  ends_at: string | null;
  registration_url: string | null;
  registration_enabled: boolean;
  status: "draft" | "published";
  created_at?: string;
};

export const CHURCH_TIME_ZONE = "America/New_York";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export function supabaseConfigured() {
  return Boolean(url && key);
}

export function publicApiUrl(path: string) {
  if (!url || !key) return null;
  return new URL(path, url).toString();
}

export function publicHeaders(token?: string): HeadersInit {
  return {
    apikey: key ?? "",
    Authorization: `Bearer ${token ?? key ?? ""}`,
    "Content-Type": "application/json",
  };
}

export async function listPublicEvents(limit = 30): Promise<ChurchEvent[]> {
  // Event filtering depends on the current request time and must not run during prerendering.
  await connection();
  const endpoint = publicApiUrl("/rest/v1/church_events");
  if (!endpoint) return [];
  const query = new URL(endpoint);
  query.searchParams.set("select", "id,title,description,category,location,starts_at,ends_at,registration_url,registration_enabled,status");
  query.searchParams.set("status", "eq.published");
  query.searchParams.set("starts_at", `gte.${new Date().toISOString()}`);
  query.searchParams.set("order", "starts_at.asc");
  query.searchParams.set("limit", String(limit));
  try {
    const response = await fetch(query, { headers: publicHeaders(), cache: "no-store" });
    if (!response.ok) {
      console.error("Church events fetch failed:", response.status);
      return [];
    }
    return (await response.json()) as ChurchEvent[];
  } catch (error) {
    console.error("Church events unavailable:", error);
    return [];
  }
}

export async function getPublicEvent(id: string): Promise<ChurchEvent | null> {
  await connection();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const endpoint = publicApiUrl("/rest/v1/church_events");
  if (!endpoint) return null;
  const query = new URL(endpoint);
  query.searchParams.set("select", "*");
  query.searchParams.set("id", `eq.${id}`);
  query.searchParams.set("status", "eq.published");
  query.searchParams.set("limit", "1");
  try {
    const response = await fetch(query, { headers: publicHeaders(), cache: "no-store" });
    if (!response.ok) return null;
    const rows = (await response.json()) as ChurchEvent[];
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

export function eventDate(iso: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: CHURCH_TIME_ZONE,
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(iso));
}

export function eventDay(iso: string) {
  const date = new Date(iso);
  return {
    month: new Intl.DateTimeFormat("en-US", { timeZone: CHURCH_TIME_ZONE, month: "short" }).format(date),
    day: new Intl.DateTimeFormat("en-US", { timeZone: CHURCH_TIME_ZONE, day: "numeric" }).format(date),
  };
}

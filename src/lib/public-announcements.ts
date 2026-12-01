import {connection} from "next/server";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
import type {Announcement} from "@/lib/announcements";
export type PublicAnnouncement=Pick<Announcement,"id"|"title"|"body"|"category"|"starts_on"|"ends_on"|"event_starts_on"|"event_ends_on"|"link_url"|"image_url">;
export async function publicAnnouncements():Promise<PublicAnnouncement[]>{
 await connection();
 const base=publicApiUrl("/rest/v1/church_announcements");if(!base)return [];
 const url=new URL(base);url.searchParams.set("select","id,title,body,category,starts_on,ends_on,event_starts_on,event_ends_on,link_url,image_url");url.searchParams.set("status","eq.published");url.searchParams.set("show_website","eq.true");url.searchParams.set("order","starts_on.desc");url.searchParams.set("limit","30");
 try{const res=await fetch(url,{headers:publicHeaders(),cache:"no-store",signal:AbortSignal.timeout(10000)});
  if(!res.ok)return [];const result:unknown=await res.json();return Array.isArray(result)?result:[];}catch{return [];}
}

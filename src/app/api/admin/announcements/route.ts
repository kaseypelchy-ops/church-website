import {NextRequest,NextResponse} from "next/server";
import {authorizedToken,sameOrigin} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
import {validateAnnouncement} from "@/lib/announcements";
const privateHeaders={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers:privateHeaders});
export async function GET(req:NextRequest){
 const token=await authorizedToken(req);if(!token)return fail("Administrator sign-in required.",401);
 const base=publicApiUrl("/rest/v1/church_announcements");if(!base)return fail("Database unavailable.",503);
 const url=new URL(base);url.searchParams.set("select","*");url.searchParams.set("order","starts_on.desc,updated_at.desc");url.searchParams.set("limit","300");
 try{const res=await fetch(url,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!res.ok)return fail("Unable to retrieve announcements.",503);const rows:unknown=await res.json();
  if(!Array.isArray(rows))return fail("Invalid announcements response.",503);return NextResponse.json(rows,{headers:privateHeaders});}
 catch{return fail("Unable to retrieve announcements.",503);}
}
export async function POST(req:NextRequest){
 if(!sameOrigin(req))return fail("Invalid origin.",403);
 const token=await authorizedToken(req);if(!token)return fail("Administrator sign-in required.",401);
 if(Number(req.headers.get("content-length")||0)>7500)return fail("Announcement too large.",413);
 const value=validateAnnouncement(await req.json().catch(()=>null));if(!value)return fail("Check title, body, dates, and destination link.",400);
 const base=publicApiUrl("/rest/v1/church_announcements");if(!base)return fail("Database unavailable.",503);
 try{const res=await fetch(base,{method:"POST",headers:{...publicHeaders(token),Prefer:"return=representation"},body:JSON.stringify(value),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!res.ok)return fail("Could not save announcement.",503);const rows:unknown=await res.json();
  if(!Array.isArray(rows)||!rows[0])return fail("Announcement not saved.",503);return NextResponse.json(rows[0],{status:201,headers:privateHeaders});}
 catch{return fail("Could not save announcement.",503);}
}

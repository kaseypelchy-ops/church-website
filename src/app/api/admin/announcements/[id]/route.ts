import {NextRequest,NextResponse} from "next/server";
import {authorizedToken,sameOrigin} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
import {validateAnnouncement} from "@/lib/announcements";
type Props={params:Promise<{id:string}>};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});
async function context(req:NextRequest,props:Props){
 const {id}=await props.params;if(!uuid.test(id))return null;
 const token=await authorizedToken(req);if(!token)return null;
 const endpoint=publicApiUrl("/rest/v1/church_announcements");if(!endpoint)return null;
 const url=new URL(endpoint);url.searchParams.set("id","eq."+id);url.searchParams.set("select","*");return {url,token};
}
export async function PATCH(req:NextRequest,props:Props){
 if(!sameOrigin(req))return fail("Invalid origin.",403);
 const c=await context(req,props);if(!c)return fail("Access denied.",401);
 if(Number(req.headers.get("content-length")||0)>7500)return fail("Announcement too large.",413);
 const body=validateAnnouncement(await req.json().catch(()=>null));if(!body)return fail("Invalid announcement fields.",400);
 try{const res=await fetch(c.url,{method:"PATCH",headers:{...publicHeaders(c.token),Prefer:"return=representation"},body:JSON.stringify(body),cache:"no-store",signal:AbortSignal.timeout(12000)});
 if(!res.ok)return fail("Unable to update announcement.",503);const rows:unknown=await res.json();
 if(!Array.isArray(rows)||!rows[0])return fail("Announcement not found.",404);return NextResponse.json(rows[0],{headers});}
 catch{return fail("Unable to update announcement.",503);}
}
export async function DELETE(req:NextRequest,props:Props){
 if(!sameOrigin(req))return fail("Invalid origin.",403);
 const c=await context(req,props);if(!c)return fail("Access denied.",401);
 try{const res=await fetch(c.url,{method:"DELETE",headers:{...publicHeaders(c.token),Prefer:"return=minimal"},cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!res.ok)return fail("Unable to delete announcement.",503);return NextResponse.json({ok:true},{headers});}
 catch{return fail("Unable to delete announcement.",503);}
}

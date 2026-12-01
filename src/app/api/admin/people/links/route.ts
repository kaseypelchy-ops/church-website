import {NextRequest,NextResponse} from "next/server";
import {authorizedToken,sameOrigin} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
import {isUuid} from "@/lib/ministry";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});
const sources={registration:"event_registrations",volunteer:"volunteer_interests"} as const;
export async function GET(req:NextRequest){
 const token=await authorizedToken(req);if(!token)return fail("Church administrator sign-in required.",401);
 const base=publicApiUrl("/rest/v1/");if(!base)return fail("Database unavailable.",503);
 try{
  const [regs,vols]=await Promise.all((["event_registrations","volunteer_interests"] as const).map(async table=>{
   const url=new URL(base+table);
   url.searchParams.set("select",table==="event_registrations"?"id,event_id,attendee_name,attendee_email,created_at,checked_in_at,person_id":"id,full_name,email,interest,status,created_at,person_id");
   url.searchParams.set("order","created_at.desc");url.searchParams.set("limit","500");
   const res=await fetch(url,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(12000)});
   if(!res.ok)throw Error("Could not read intake records.");
   return res.json();
  }));
  return NextResponse.json({registrations:regs,volunteers:vols},{headers});
 }catch{return fail("Unable to load intake records.",503)}
}
export async function PATCH(req:NextRequest){
 if(!sameOrigin(req))return fail("Invalid origin.",403);
 const token=await authorizedToken(req);if(!token)return fail("Church administrator sign-in required.",401);
 if(Number(req.headers.get("content-length")||0)>1000)return fail("Invalid request size.",413);
 const input:unknown=await req.json().catch(()=>null);
 if(!input||typeof input!=="object"||Array.isArray(input))return fail("Invalid link.",400);
 const {source,id,person_id}=input as Record<string,unknown>;
 if((source!=="registration"&&source!=="volunteer")||!isUuid(id)||!(person_id===null||isUuid(person_id)))return fail("Invalid intake link.",400);
 const endpoint=publicApiUrl("/rest/v1/"+sources[source]);if(!endpoint)return fail("Database unavailable.",503);
 const url=new URL(endpoint);url.searchParams.set("id","eq."+id);
 try{
  const response=await fetch(url,{method:"PATCH",headers:{...publicHeaders(token),Prefer:"return=representation"},body:JSON.stringify({person_id}),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!response.ok)return fail("Unable to link record to person.",503);
  const rows=await response.json();if(!Array.isArray(rows)||rows.length!==1)return fail("Intake record not found.",404);
  return NextResponse.json({ok:true},{headers});
 }catch{return fail("Unable to save intake link.",503)}
}

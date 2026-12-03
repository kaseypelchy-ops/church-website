import {NextRequest,NextResponse} from "next/server";
import {authorizedToken,sameOrigin} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
import {isUuid,MinistryKind,ministryKinds,validateMinistry} from "@/lib/ministry";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});
const map={teams:"ministry_teams",participation:"ministry_participation",shifts:"ministry_shifts"} as const;
function kindFrom(req:NextRequest):MinistryKind|null{
 const kind=req.nextUrl.searchParams.get("kind");
 return ministryKinds.find(v=>v===kind)??null;
}
export async function GET(req:NextRequest){
 const token=await authorizedToken(req);if(!token)return fail("Church administrator sign-in required.",401);
 const kind=kindFrom(req);if(!kind)return fail("Invalid ministry record type.",400);
 const base=publicApiUrl("/rest/v1/"+map[kind]);if(!base)return fail("Database unavailable.",503);
 const url=new URL(base);url.searchParams.set("select","*");url.searchParams.set("limit","1000");
 url.searchParams.set("order",kind==="shifts"?"starts_at.asc":kind==="teams"?"name.asc":"created_at.desc");
 try{
  const res=await fetch(url,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!res.ok)return fail("Unable to load ministry records.",503);
  return NextResponse.json(await res.json(),{headers});
 }catch{return fail("Ministry records unavailable.",503)}
}
async function change(req:NextRequest,method:"POST"|"PATCH"){
 if(!sameOrigin(req))return fail("Invalid origin.",403);
 const token=await authorizedToken(req);if(!token)return fail("Church administrator sign-in required.",401);
 if(Number(req.headers.get("content-length")||0)>7000)return fail("Record too large.",413);
 const kind=kindFrom(req);if(!kind)return fail("Invalid ministry record type.",400);
 const id=req.nextUrl.searchParams.get("id");
 if(method==="PATCH"&&!isUuid(id))return fail("Invalid record ID.",400);
 const body=await req.json().catch(()=>null);
 const input=validateMinistry(kind,body);if(!input)return fail("Check the ministry fields and dates.",400);
 if(method==="POST"&&kind==="participation"&&input.status!=="interested")return fail("New ministry participants must begin as Interested. Approve them separately after review.",400);
 const endpoint=publicApiUrl("/rest/v1/"+map[kind]);if(!endpoint)return fail("Database unavailable.",503);
 const url=new URL(endpoint);if(id&&method==="PATCH")url.searchParams.set("id","eq."+id);
 try{
  const res=await fetch(url,{method,headers:{...publicHeaders(token),Prefer:"return=representation"},body:JSON.stringify(input),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!res.ok)return fail("Unable to save ministry record. Check for duplicate assignments or time slots.",res.status===409?409:503);
  const rows=await res.json();if(!Array.isArray(rows)||rows.length!==1)return fail("Record not found.",404);
  return NextResponse.json(rows[0],{status:method==="POST"?201:200,headers});
 }catch{return fail("Unable to save ministry record.",503)}
}
export const POST=(req:NextRequest)=>change(req,"POST");
export const PATCH=(req:NextRequest)=>change(req,"PATCH");

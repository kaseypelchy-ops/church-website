import {NextRequest,NextResponse} from "next/server";
import {authorizedToken,sameOrigin} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
import {validRecordId} from "@/lib/church-people";
import {validateClearance} from "@/lib/volunteer-clearances";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});
export async function GET(req:NextRequest){
 const token=await authorizedToken(req);if(!token)return fail("Administrator sign-in required.",401);
 const personId=req.nextUrl.searchParams.get("person_id")||"";
 if(!validRecordId(personId))return fail("Invalid person ID.",400);
 const base=publicApiUrl("/rest/v1/church_volunteer_clearances");
 if(!base)return fail("Clearance data unavailable.",503);
 const u=new URL(base);u.searchParams.set("person_id","eq."+personId);u.searchParams.set("select","id,person_id,check_type,status,submitted_on,verified_on,expires_on,provider,external_reference,reviewed_by,updated_at,created_at");u.searchParams.set("order","check_type.asc");
 try{
  const r=await fetch(u,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(15000)});
  if(!r.ok)return fail("Unable to load clearance records.",503);
  return NextResponse.json(await r.json(),{headers});
 }catch{return fail("Unable to load clearance records.",503);}
}
export async function PUT(req:NextRequest){
 if(!sameOrigin(req))return fail("Invalid origin.",403);
 const token=await authorizedToken(req);if(!token)return fail("Administrator sign-in required.",401);
 if(Number(req.headers.get("content-length")||0)>3000)return fail("Record too large.",413);
 const body:unknown=await req.json().catch(()=>null);
 const item=validateClearance(body);if(!item)return fail("Check clearance type, status, dates and fields.",400);
 const personBase=publicApiUrl("/rest/v1/church_people");
 const base=publicApiUrl("/rest/v1/church_volunteer_clearances");
 if(!base||!personBase)return fail("Clearance data unavailable.",503);
 const u=new URL(personBase);u.searchParams.set("id","eq."+item.person_id);u.searchParams.set("select","id");
 try{
  const person=await fetch(u,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!person.ok||!(await person.json() as unknown[]).length)return fail("Person not found.",404);
  const userEndpoint=publicApiUrl("/auth/v1/user");
  if(!userEndpoint)return fail("Authentication unavailable.",503);
  const auth=await fetch(userEndpoint,{headers:publicHeaders(token),cache:"no-store"});
  if(!auth.ok)return fail("Authorization expired.",401);
  const user=await auth.json() as {id:string};
  const record={...item,reviewed_by:user.id,updated_at:new Date().toISOString()};
  const writeUrl=new URL(base);writeUrl.searchParams.set("on_conflict","person_id,check_type");
  const result=await fetch(writeUrl,{method:"POST",headers:{...publicHeaders(token),Prefer:"resolution=merge-duplicates,return=representation"},body:JSON.stringify(record),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!result.ok)return fail("Unable to save clearance record.",503);
  const saved=await result.json() as unknown[];if(saved.length!==1)return fail("Unable to save clearance record.",503);
  return NextResponse.json(saved[0],{headers});
 }catch{return fail("Unable to save clearance record.",503);}
}

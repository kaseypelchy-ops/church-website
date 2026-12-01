import {NextRequest,NextResponse} from "next/server";
import {authorizedToken,sameOrigin} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
import {validatePerson,validateHousehold,validRecordId} from "@/lib/church-people";
const privateHeaders={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers:privateHeaders});
type Kind="people"|"households";
const table=(kind:Kind)=>kind==="people"?"church_people":"church_households";
export async function GET(req:NextRequest){
 const token=await authorizedToken(req);if(!token)return fail("Church administrator sign-in required.",401);
 const kind=req.nextUrl.searchParams.get("kind");
 if(kind!=="people"&&kind!=="households")return fail("Invalid directory type.",400);
 const base=publicApiUrl("/rest/v1/"+table(kind));if(!base)return fail("Database unavailable.",503);
 const url=new URL(base);url.searchParams.set("select","*");url.searchParams.set("order",kind==="people"?"last_name.asc,first_name.asc":"name.asc");url.searchParams.set("limit","500");
 try{
  const res=await fetch(url,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!res.ok)return fail("Unable to load directory. Check database migration.",503);
  return NextResponse.json(await res.json(),{headers:privateHeaders});
 }catch{return fail("Directory unavailable.",503)}
}
export async function POST(req:NextRequest){
 if(!sameOrigin(req))return fail("Invalid origin.",403);
 const token=await authorizedToken(req);if(!token)return fail("Church administrator sign-in required.",401);
 if(Number(req.headers.get("content-length")||0)>8000)return fail("Record too large.",413);
 const kind=req.nextUrl.searchParams.get("kind");
 if(kind!=="people"&&kind!=="households")return fail("Invalid directory type.",400);
 const input=await req.json().catch(()=>null),value=kind==="people"?validatePerson(input):validateHousehold(input);
 if(!value)return fail("Check required fields and formats.",400);
 const base=publicApiUrl("/rest/v1/"+table(kind));if(!base)return fail("Database unavailable.",503);
 try{
  const res=await fetch(base,{method:"POST",headers:{...publicHeaders(token),Prefer:"return=representation"},body:JSON.stringify(value),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!res.ok)return fail("Unable to create directory record.",503);
  const rows=await res.json();return NextResponse.json(rows[0],{status:201,headers:privateHeaders});
 }catch{return fail("Unable to save directory record.",503)}
}
export async function PATCH(req:NextRequest){
 if(!sameOrigin(req))return fail("Invalid origin.",403);
 const token=await authorizedToken(req);if(!token)return fail("Church administrator sign-in required.",401);
 if(Number(req.headers.get("content-length")||0)>8000)return fail("Record too large.",413);
 const kind=req.nextUrl.searchParams.get("kind"),id=req.nextUrl.searchParams.get("id")||"";
 if((kind!=="people"&&kind!=="households")||!validRecordId(id))return fail("Invalid directory record.",400);
 const input=await req.json().catch(()=>null),value=kind==="people"?validatePerson(input):validateHousehold(input);
 if(!value)return fail("Check required fields and formats.",400);
 const base=publicApiUrl("/rest/v1/"+table(kind));if(!base)return fail("Database unavailable.",503);
 const url=new URL(base);url.searchParams.set("id","eq."+id);
 try{
  const res=await fetch(url,{method:"PATCH",headers:{...publicHeaders(token),Prefer:"return=representation"},body:JSON.stringify(value),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!res.ok)return fail("Unable to update directory record.",503);
  const rows=await res.json();if(!Array.isArray(rows)||!rows.length)return fail("Record not found.",404);
  return NextResponse.json(rows[0],{headers:privateHeaders});
 }catch{return fail("Unable to save directory record.",503)}
}

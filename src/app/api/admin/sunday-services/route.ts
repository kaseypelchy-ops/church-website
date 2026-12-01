import {NextRequest,NextResponse} from "next/server";
import {authorizedToken,sameOrigin} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
import {validateSundayService} from "@/lib/sunday-services";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});
const endpoint=()=>publicApiUrl("/rest/v1/church_sunday_services");
export async function GET(req:NextRequest){
 const token=await authorizedToken(req);if(!token)return fail("Church administrator sign-in required.",401);
 const base=endpoint();if(!base)return fail("Service database unavailable.",503);
 const url=new URL(base);
 url.searchParams.set("select","*");
 const date=req.nextUrl.searchParams.get("date");
 if(date){if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return fail("Invalid Sunday date.",400);url.searchParams.set("sunday_date","eq."+date);}
 url.searchParams.set("order","sunday_date.desc");url.searchParams.set("limit",date?"1":"200");
 try{const res=await fetch(url,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(12000)});if(!res.ok)return fail("Unable to load Sunday services.",503);const body:unknown=await res.json();return Array.isArray(body)?NextResponse.json(body,{headers}):fail("Invalid service response.",503);}
 catch{return fail("Unable to load Sunday services.",503);}
}
export async function POST(req:NextRequest){
 if(!sameOrigin(req))return fail("Invalid origin.",403);
 const token=await authorizedToken(req);if(!token)return fail("Church administrator sign-in required.",401);
 if(Number(req.headers.get("content-length")||0)>120000)return fail("Service details are too large.",413);
 const value=validateSundayService(await req.json().catch(()=>null));if(!value)return fail("Check the Sunday date, service details, links, and order of worship.",400);
 const base=endpoint();if(!base)return fail("Service database unavailable.",503);
 const url=new URL(base);url.searchParams.set("on_conflict","sunday_date");
 try{const res=await fetch(url,{method:"POST",headers:{...publicHeaders(token),Prefer:"resolution=merge-duplicates,return=representation"},body:JSON.stringify({...value,updated_at:new Date().toISOString()}),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!res.ok)return fail("Unable to save Sunday service.",503);
  const rows:unknown=await res.json();return Array.isArray(rows)&&rows[0]?NextResponse.json(rows[0],{headers}):fail("Sunday service was not returned after saving.",503);}
 catch{return fail("Unable to save Sunday service.",503);}
}

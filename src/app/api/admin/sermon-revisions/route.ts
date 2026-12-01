import {NextRequest,NextResponse} from "next/server";
import {authorizedToken,sameOrigin} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});
const dateOk=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+"T12:00:00Z"));
const base=()=>publicApiUrl("/rest/v1/church_sermon_revisions");
export async function GET(req:NextRequest){
 const token=await authorizedToken(req);if(!token)return fail("Sign in as church administrator.",401);
 const date=req.nextUrl.searchParams.get("date")||"";
 if(!dateOk(date))return fail("Invalid Sunday date.",400);
 const endpoint=base();if(!endpoint)return fail("Revision history unavailable.",503);
 const url=new URL(endpoint);url.searchParams.set("select","id,created_at,reason,content");url.searchParams.set("sunday_date","eq."+date);url.searchParams.set("order","created_at.desc");url.searchParams.set("limit","40");
 try{const res=await fetch(url,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(12000)});if(!res.ok)return fail("Unable to load revisions.",503);const rows:unknown=await res.json();return NextResponse.json(Array.isArray(rows)?rows:[],{headers});}catch{return fail("Unable to load revisions.",503);}
}
export async function POST(req:NextRequest){
 if(!sameOrigin(req))return fail("Invalid origin.",403);
 const token=await authorizedToken(req);if(!token)return fail("Sign in as church administrator.",401);
 const input=await req.json().catch(()=>null);
 if(!input||typeof input!=="object"||Array.isArray(input))return fail("Invalid checkpoint request.",400);
 const data=input as Record<string,unknown>,date=data.sunday_date,content=data.content;
 if(typeof date!=="string"||!dateOk(date)||typeof content!=="string"||content.length>100000)return fail("Invalid checkpoint.",400);
 const endpoint=base();if(!endpoint)return fail("Revision history unavailable.",503);
 try{const res=await fetch(endpoint,{method:"POST",headers:{...publicHeaders(token),Prefer:"return=representation"},body:JSON.stringify({sunday_date:date,content,reason:"Manual checkpoint"}),cache:"no-store",signal:AbortSignal.timeout(12000)});if(!res.ok)return fail("Unable to create checkpoint. Save the manuscript first.",503);const rows=await res.json() as unknown[];return NextResponse.json(rows[0],{status:201,headers});}catch{return fail("Unable to create checkpoint.",503);}
}

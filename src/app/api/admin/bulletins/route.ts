import {NextRequest,NextResponse} from "next/server";
import {authorizedToken,sameOrigin} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
import {validateBulletin} from "@/lib/bulletins";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});
const endpoint=()=>publicApiUrl("/rest/v1/church_bulletins");
export async function GET(req:NextRequest){
 const token=await authorizedToken(req);if(!token)return fail("Administrator sign-in required.",401);
 const base=endpoint();if(!base)return fail("Database unavailable.",503);
 const url=new URL(base);url.searchParams.set("select","id,title,sunday_date,layout,status,blocks,created_at,updated_at");url.searchParams.set("order","sunday_date.desc,updated_at.desc");url.searchParams.set("limit","200");
 try{const response=await fetch(url,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(12000)});
 if(!response.ok)return fail("Unable to load bulletins.",503);const rows:unknown=await response.json();
 if(!Array.isArray(rows))return fail("Invalid bulletin response.",503);return NextResponse.json(rows,{headers});}
 catch{return fail("Unable to load bulletins.",503);}
}
export async function POST(req:NextRequest){
 if(!sameOrigin(req))return fail("Invalid origin.",403);
 const token=await authorizedToken(req);if(!token)return fail("Administrator sign-in required.",401);
 if(Number(req.headers.get("content-length")||0)>110000)return fail("Bulletin too large.",413);
 const value=validateBulletin(await req.json().catch(()=>null));if(!value)return fail("Check the bulletin fields, blocks, or links.",400);
 const base=endpoint();if(!base)return fail("Database unavailable.",503);
 try{const res=await fetch(base,{method:"POST",headers:{...publicHeaders(token),Prefer:"return=representation"},body:JSON.stringify(value),cache:"no-store",signal:AbortSignal.timeout(12000)});
 if(!res.ok)return fail("Unable to create bulletin.",503);const rows:unknown=await res.json();if(!Array.isArray(rows)||!rows[0])return fail("Bulletin not saved.",503);
 return NextResponse.json(rows[0],{status:201,headers});}catch{return fail("Unable to create bulletin.",503);}
}

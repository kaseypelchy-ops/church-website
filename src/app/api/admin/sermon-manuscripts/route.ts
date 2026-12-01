import {NextRequest,NextResponse} from "next/server";
import {authorizedToken,sameOrigin} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});
const validDate=(date:string)=>/^\d{4}-\d{2}-\d{2}$/.test(date)&&!Number.isNaN(Date.parse(date+"T12:00:00Z"));
const endpoint=()=>publicApiUrl("/rest/v1/church_sermon_manuscripts");
export async function GET(req:NextRequest){
 const token=await authorizedToken(req);if(!token)return fail("Church administrator sign-in required.",401);
 const date=req.nextUrl.searchParams.get("date")||"";
 if(!validDate(date))return fail("Invalid service date.",400);
 const base=endpoint();if(!base)return fail("Manuscript storage unavailable.",503);
 const url=new URL(base);url.searchParams.set("sunday_date","eq."+date);url.searchParams.set("select","sunday_date,content,updated_at,revision_checkpoint");url.searchParams.set("limit","1");
 try{const res=await fetch(url,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(12000)});if(!res.ok)return fail("Unable to load manuscript.",503);const rows=await res.json() as unknown[];return NextResponse.json(Array.isArray(rows)?rows[0]||null:null,{headers});}
 catch{return fail("Unable to load manuscript.",503);}
}
export async function PUT(req:NextRequest){
 if(!sameOrigin(req))return fail("Invalid origin.",403);
 const token=await authorizedToken(req);if(!token)return fail("Church administrator sign-in required.",401);
 if(Number(req.headers.get("content-length")||0)>130000)return fail("Manuscript too large.",413);
 const raw=await req.json().catch(()=>null);
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return fail("Invalid manuscript.",400);
 const body=raw as Record<string,unknown>,date=body.sunday_date,content=body.content,expected=body.expected_updated_at;
 if(typeof date!=="string"||!validDate(date)||typeof content!=="string"||content.length>100000||!(expected===null||typeof expected==="string"))return fail("Check manuscript fields and size.",400);
 const base=endpoint();if(!base)return fail("Manuscript storage unavailable.",503);
 const url=new URL(base);let method:"POST"|"PATCH",payload:Record<string,unknown>;
 if(expected===null){method="POST";payload={sunday_date:date,content};}
 else{if(!Number.isFinite(Date.parse(expected as string)))return fail("Invalid manuscript version.",400);method="PATCH";payload={content};url.searchParams.set("sunday_date","eq."+date);url.searchParams.set("updated_at","eq."+(expected as string));}
 try{const res=await fetch(url,{method,headers:{...publicHeaders(token),Prefer:"return=representation"},body:JSON.stringify(payload),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(res.status===409||res.status===23505)return fail("This sermon was edited in another session. Copy your changes before reloading.",409);
  if(!res.ok)return fail("Unable to save manuscript.",503);
  const rows=await res.json() as unknown[];
  if(!Array.isArray(rows)||!rows[0])return fail("This manuscript has changed in another session. Copy your changes and reload.",409);
  return NextResponse.json(rows[0],{headers});
 }catch{return fail("Unable to save manuscript.",503);}
}

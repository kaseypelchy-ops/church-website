import {NextRequest,NextResponse} from "next/server";
import {authorizedToken,sameOrigin} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
import {isInsertId,validateInsert} from "@/lib/bulletin-inserts";
const cache={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers:cache});
const base=()=>publicApiUrl("/rest/v1/church_bulletin_inserts");
export async function GET(req:NextRequest){
 const token=await authorizedToken(req);if(!token)return fail("Administrator sign-in required.",401);
 const endpoint=base();if(!endpoint)return fail("Database not configured.",503);
 const id=req.nextUrl.searchParams.get("id"),bulletinId=req.nextUrl.searchParams.get("bulletin_id");
 if(id&&!isInsertId(id)||bulletinId&&!isInsertId(bulletinId))return fail("Invalid insert identifier.",400);
 const url=new URL(endpoint);url.searchParams.set("select","id,bulletin_id,is_template,title,size,sides,status,blocks,created_at,updated_at");
 if(id)url.searchParams.set("id","eq."+id);
 else if(bulletinId)url.searchParams.set("or", "(bulletin_id.eq."+bulletinId+",is_template.eq.true)");
 else url.searchParams.set("is_template","eq.true");
 url.searchParams.set("order","updated_at.desc");url.searchParams.set("limit",id?"1":"200");
 try{const res=await fetch(url,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!res.ok)return fail("Unable to load inserts.",503);
  const rows:unknown=await res.json();if(!Array.isArray(rows))return fail("Invalid insert response.",503);
  return NextResponse.json(rows,{headers:cache});
 }catch{return fail("Unable to load inserts.",503);}
}
async function mutate(req:NextRequest,method:"POST"|"PATCH"|"DELETE"){
 if(!sameOrigin(req))return fail("Invalid origin.",403);
 const token=await authorizedToken(req);if(!token)return fail("Administrator sign-in required.",401);
 const id=req.nextUrl.searchParams.get("id");
 if(method!=="POST"&&!isInsertId(id))return fail("Invalid insert ID.",400);
 const endpoint=base();if(!endpoint)return fail("Database not configured.",503);
 if(Number(req.headers.get("content-length")||0)>100000)return fail("Insert is too large.",413);
 const value=method==="DELETE"?null:validateInsert(await req.json().catch(()=>null));
 if(method!=="DELETE"&&!value)return fail("Check the insert fields, blocks and print settings.",400);
 const url=new URL(endpoint);if(id)url.searchParams.set("id","eq."+id);
 try{
  const res=await fetch(url,{method,headers:{...publicHeaders(token),Prefer:"return=representation"},body:value?JSON.stringify(value):undefined,cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!res.ok)return fail(res.status===409?"This insert could not be saved because its bulletin does not exist.":"Unable to save insert.",res.status===409?409:503);
  const rows:unknown=await res.json();if(!Array.isArray(rows))return fail("Unexpected insert response.",503);
  if(method==="DELETE")return NextResponse.json({ok:true},{headers:cache});
  if(rows.length!==1)return fail("Insert was not found.",404);
  return NextResponse.json(rows[0],{status:method==="POST"?201:200,headers:cache});
 }catch{return fail("Unable to save insert.",503);}
}
export const POST=(req:NextRequest)=>mutate(req,"POST");
export const PATCH=(req:NextRequest)=>mutate(req,"PATCH");
export const DELETE=(req:NextRequest)=>mutate(req,"DELETE");

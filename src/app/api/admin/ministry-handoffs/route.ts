import {NextRequest,NextResponse} from "next/server";
import {authorizedToken,sameOrigin} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
import {isUuid} from "@/lib/ministry";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});
type HandoffInput={person_id?:unknown;team_id?:unknown;role?:unknown;note?:unknown};
const obj=(v:unknown):v is Record<string,unknown>=>Boolean(v)&&typeof v==="object"&&!Array.isArray(v);
const endpoint=()=>publicApiUrl("/rest/v1/ministry_handoffs");
export async function GET(req:NextRequest){
 const token=await authorizedToken(req);if(!token)return fail("Church Office sign-in required.",401);
 const base=endpoint();if(!base)return fail("Handoff database unavailable.",503);
 const url=new URL(base);url.searchParams.set("select","id,participation_id,team_id,person_id,status,follow_up_notes,created_by,created_at,updated_at");
 url.searchParams.set("order","created_at.desc");url.searchParams.set("limit","1000");
 try{const res=await fetch(url,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!res.ok)return fail("Unable to load ministry notifications.",503);
  return NextResponse.json(await res.json(),{headers});
 }catch{return fail("Ministry notifications unavailable.",503)}
}
export async function POST(req:NextRequest){
 if(!sameOrigin(req))return fail("Invalid request origin.",403);
 const token=await authorizedToken(req);if(!token)return fail("Church Office sign-in required.",401);
 if(Number(req.headers.get("content-length")||0)>4000)return fail("Request is too large.",413);
 const body:unknown=await req.json().catch(()=>null);if(!obj(body))return fail("Invalid volunteer handoff.",400);
 const input=body as HandoffInput;
 const role=typeof input.role==="string"?input.role.trim():"volunteer",note=typeof input.note==="string"?input.note.trim():"";
 if(!isUuid(input.person_id)||!isUuid(input.team_id)||role.length<2||role.length>60||note.length>1200)return fail("Select a person and ministry, and check the role and note.",400);
 const base=publicApiUrl("/rest/v1/rpc/submit_ministry_handoff");if(!base)return fail("Handoff service unavailable.",503);
 try{const res=await fetch(base,{method:"POST",headers:publicHeaders(token),body:JSON.stringify({p_person_id:input.person_id,p_team_id:input.team_id,p_role:role,p_note:note}),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!res.ok){const e=await res.json().catch(()=>({})) as {message?:string};const message=e.message||"";return fail(message.includes("already has a record")?"This person already belongs to that ministry. Check their existing participation.":"Unable to create handoff. Check the person and ministry.",message.includes("already has a record")?409:503);}
  return NextResponse.json(await res.json(),{status:201,headers});
 }catch{return fail("Unable to create handoff.",503)}
}
export async function PATCH(req:NextRequest){
 if(!sameOrigin(req))return fail("Invalid request origin.",403);
 const token=await authorizedToken(req);if(!token)return fail("Church Office sign-in required.",401);
 const id=req.nextUrl.searchParams.get("id");if(!isUuid(id))return fail("Invalid handoff.",400);
 const body:unknown=await req.json().catch(()=>null);if(!obj(body))return fail("Invalid update.",400);
 const status=body.status,note=body.follow_up_notes;
 if(!["new","contacted","screening","ready","closed"].includes(String(status))||typeof note!=="string"||note.length>1200)return fail("Check status and follow-up notes.",400);
 const base=endpoint();if(!base)return fail("Handoff database unavailable.",503);
 const url=new URL(base);url.searchParams.set("id","eq."+id);
 try{const res=await fetch(url,{method:"PATCH",headers:{...publicHeaders(token),Prefer:"return=representation"},body:JSON.stringify({status,follow_up_notes:note,updated_at:new Date().toISOString()}),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!res.ok)return fail("Unable to save the handoff.",503);
  const rows:unknown=await res.json();if(!Array.isArray(rows)||rows.length!==1)return fail("Handoff not found.",404);
  return NextResponse.json(rows[0],{headers});
 }catch{return fail("Unable to update handoff.",503)}
}

import {NextRequest,NextResponse} from "next/server";
import {ACCESS_COOKIE,sameOrigin} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
import {validateCareMutation,uuid,type CareRole,type CareCase} from "@/lib/pastoral-care";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});
async function read(token:string,table:string,select:string,filters:Record<string,string>={}){
 const base=publicApiUrl("/rest/v1/"+table); if(!base)throw Error("Unavailable");
 const url=new URL(base); url.searchParams.set("select",select);
 for(const [key,value] of Object.entries(filters))url.searchParams.set(key,value);
 const res=await fetch(url,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(15000)});
 if(!res.ok)throw Error("Unavailable");
 const rows:unknown=await res.json(); if(!Array.isArray(rows))throw Error("Unavailable"); return rows;
}
async function session(req:NextRequest):Promise<{token:string;role:CareRole}|null>{
 const token=req.cookies.get(ACCESS_COOKIE)?.value; const url=publicApiUrl("/auth/v1/user");
 if(!token||!url)return null;
 try{
  const res=await fetch(url,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(10000)});
  if(!res.ok)return null;
  const user=await res.json(); if(!uuid(user.id))return null;
  const rows=await read(token,"pastoral_care_users","role",{user_id:"eq."+user.id,limit:"1"});
  const role=rows[0]?.role;
  return role==="pastor"||role==="caregiver"?{token,role}:null;
 }catch{return null;}
}
export async function GET(req:NextRequest){
 const access=await session(req); if(!access)return fail("Pastoral care access is restricted. Ask the pastor to authorize your account.",403);
 const {token,role}=access;
 try{
  const cases=await read(token,"pastoral_care_cases","id,person_id,household_id,title,category,status,priority,assigned_to,confidentiality",{order:"created_at.desc"}) as CareCase[];
  const scoped=(key:"person_id"|"household_id",table:string,select:string,filters:Record<string,string>)=>{
   const ids=[...new Set(cases.map(c=>c[key]).filter(uuid))];
   return role==="pastor"?read(token,table,select,filters):ids.length?read(token,table,select,{id:"in.("+ids.join(",")+")"}):Promise.resolve([]);
  };
  const [notes,tasks,visits,prayers,people,households,roster]=await Promise.all([
   role==="pastor"?read(token,"pastoral_care_notes","id,case_id,body,created_at",{order:"created_at.desc"}):[],
   read(token,"pastoral_care_tasks","id,case_id,title,due_date,status",{order:"due_date.asc"}),
   read(token,"pastoral_care_visits","id,case_id,visit_date,kind,status",{order:"visit_date.asc"}),
   role==="pastor"?read(token,"pastoral_prayer_requests","id,full_name,email,message,sharing_preference,status,created_at",{order:"created_at.desc"}):[],
   scoped("person_id","church_people","id,first_name,last_name",{order:"last_name.asc"}),
   scoped("household_id","church_households","id,name",{order:"name.asc"}),
   read(token,"pastoral_care_users","user_id,display_name,role",{order:"display_name.asc"})
  ]);
  return NextResponse.json({role,cases,notes,tasks,visits,prayers,people,households,roster},{headers});
 }catch{return fail("Pastoral care is unavailable. Check the database setup.",503);}
}
async function mutate(req:NextRequest,method:"POST"|"PATCH"){
 if(!sameOrigin(req))return fail("Invalid request origin.",403);
 const access=await session(req); if(!access)return fail("Pastoral care access is restricted.",403);
 if(Number(req.headers.get("content-length")??0)>20000)return fail("Request too large.",413);
 const input=await req.json().catch(()=>null);
 const mutation=validateCareMutation(input,access.role,method);
 if(!mutation)return fail("Invalid or unauthorized update.",400);
 const base=publicApiUrl("/rest/v1/"+mutation.table); if(!base)return fail("Database unavailable.",503);
 const url=new URL(base); if(method==="PATCH")url.searchParams.set("id","eq."+mutation.id);
 url.searchParams.set("select","id");
 try{
  const res=await fetch(url,{method,headers:{...publicHeaders(access.token),Prefer:"return=representation"},body:JSON.stringify(mutation.body),cache:"no-store",signal:AbortSignal.timeout(15000)});
  if(!res.ok)return fail("Unable to save. Check the information and permissions.",res.status===403?403:400);
  const rows:unknown=await res.json(); if(!Array.isArray(rows)||rows.length!==1)return fail("Record not found or not permitted.",404);
  return NextResponse.json({ok:true},{headers});
 }catch{return fail("Unable to save.",503);}
}
export const POST=(req:NextRequest)=>mutate(req,"POST");
export const PATCH=(req:NextRequest)=>mutate(req,"PATCH");

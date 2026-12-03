import {NextRequest,NextResponse} from "next/server";
import {authorizedToken,sameOrigin} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
import {validateTask,isTaskId,type ChurchTask,type WorkSignal} from "@/lib/church-office-tasks";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});
async function userIdentity(req:NextRequest){
 const token=await authorizedToken(req);if(!token)return null;
 const url=publicApiUrl("/auth/v1/user");if(!url)return null;
 const res=await fetch(url,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(12000)}).catch(()=>null);
 if(!res?.ok)return null;
 const data=await res.json().catch(()=>null) as {id?:string}|null;
 return data?.id&&isTaskId(data.id)?{id:data.id,token}:null;
}
const table=(name:string)=>publicApiUrl("/rest/v1/"+name);
async function getRows(token:string,name:string,select:string,where:Record<string,string>={},limit=500):Promise<Record<string,unknown>[]>{
 const base=table(name);if(!base)throw Error("Database unavailable");
 const url=new URL(base);url.searchParams.set("select",select);url.searchParams.set("limit",String(limit));
 for(const [key,value] of Object.entries(where))url.searchParams.set(key,value);
 const res=await fetch(url,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(13000)});
 if(!res.ok)throw Error("Unable to read "+name);
 const rows:unknown=await res.json();if(!Array.isArray(rows))throw Error("Unexpected response");
 return rows as Record<string,unknown>[];
}
export async function GET(req:NextRequest){
 const identity=await userIdentity(req);if(!identity)return fail("Church Office sign-in required.",401);
 try{
  const [tasks,inquiries,volunteers,bulletins,supplies,services,shifts,handoffs,ministryTeams]=await Promise.all([
   getRows(identity.token,"church_office_tasks","*",{},600),
   getRows(identity.token,"church_inquiries","id,status",{status:"in.(new,in_progress)"}),
   getRows(identity.token,"volunteer_interests","id,status",{status:"in.(new,contacted)"}),
   getRows(identity.token,"church_bulletins","id,title,status,sunday_date",{status:"eq.draft"}),
   getRows(identity.token,"hospitality_inventory_items","id,quantity,target_quantity,active",{active:"eq.true"}),
   getRows(identity.token,"church_sunday_services","id,sunday_date,status",{status:"eq.draft"}),
   getRows(identity.token,"ministry_shifts","id,status,starts_at",{status:"eq.assigned"},1000),
   getRows(identity.token,"ministry_handoffs","id,status,team_id",{status:"in.(new,contacted,screening,ready)"}),
   getRows(identity.token,"ministry_teams","id,name,category",{active:"eq.true"})
  ]);
  const churchDate=(date:Date)=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).format(date);
  const today=churchDate(new Date());
  const inRange=(v:unknown)=>typeof v==="string"&&v>=today&&v<=churchDate(new Date(Date.now()+14*86400000));
  const signals:WorkSignal[]=[
   {id:"inquiries",title:"Respond to visitor messages",detail:"Open or in-progress messages waiting for follow-up",area:"communications",href:"/admin/inquiries",count:inquiries.length,kind:"system"},
   {id:"volunteers",title:"Follow up with potential volunteers",detail:"New and contacted volunteer requests",area:"volunteers",href:"/admin/volunteers",count:volunteers.length,kind:"system"},
   {id:"bulletins",title:"Finish upcoming Sunday bulletins",detail:"Draft bulletins for today or future Sundays",area:"sunday",href:"/admin/sunday",count:bulletins.filter(b=>typeof b.sunday_date==="string"&&b.sunday_date>=today).length,kind:"system"},
   {id:"service",title:"Complete upcoming service preparation",detail:"Draft Sunday service plans in the next 14 days",area:"sunday",href:"/admin/sunday/service",count:services.filter(s=>inRange(s.sunday_date)).length,kind:"system"},
   {id:"supplies",title:"Review supplies that need purchasing",detail:"Out of stock or below target; configure target quantities where needed",area:"hospitality",href:"/admin/hospitality-inventory",count:supplies.filter(i=>Number(i.quantity)===0||Number(i.quantity)<Number(i.target_quantity)).length,kind:"system"},
   {id:"shifts",title:"Review unconfirmed volunteer shifts",detail:"Assigned, not yet confirmed volunteer shifts in the next 14 days",area:"volunteers",href:"/admin/volunteer-planner",count:shifts.filter(s=>typeof s.starts_at==="string"&&inRange(churchDate(new Date(s.starts_at)))).length,kind:"system"}
  ];
  for(const team of ministryTeams){
   const count=handoffs.filter(h=>h.team_id===team.id).length;
   if(!count||typeof team.id!=="string"||typeof team.name!=="string")continue;
   const category=String(team.category);
   const area:WorkSignal["area"]=category==="hospitality"?"hospitality":category==="worship"?"worship":category==="missions"?"missions":category==="events"?"events":"volunteers";
   signals.push({id:"handoff-"+team.id,title:team.name+" volunteer handoffs",detail:"New volunteers awaiting ministry contact, orientation or approval review",area,href:"/admin/ministry-handoffs?team="+encodeURIComponent(team.id),count,kind:"system"});
  }
  const actionableSignals=signals.filter(s=>s.count>0);
  return NextResponse.json({tasks:tasks as ChurchTask[],signals:actionableSignals,userId:identity.id},{headers});
 }catch{return fail("Some task sources are unavailable. Refresh or try again.",503);}
}
export async function POST(req:NextRequest){
 if(!sameOrigin(req))return fail("Invalid origin.",403);
 const identity=await userIdentity(req);if(!identity)return fail("Church Office sign-in required.",401);
 if(Number(req.headers.get("content-length")||0)>5000)return fail("Task too large.",413);
 const input=validateTask(await req.json().catch(()=>null),true);if(!input)return fail("Check the task fields.",400);
 const base=table("church_office_tasks");if(!base)return fail("Task database unavailable.",503);
 try{
  const res=await fetch(base,{method:"POST",headers:{...publicHeaders(identity.token),Prefer:"return=representation"},body:JSON.stringify({...input,created_by:identity.id,completed_at:input.status==="done"?new Date().toISOString():null}),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!res.ok)return fail("Unable to create task.",503);
  const data=await res.json();return NextResponse.json(data[0],{status:201,headers});
 }catch{return fail("Unable to create task.",503)}
}
export async function PATCH(req:NextRequest){
 if(!sameOrigin(req))return fail("Invalid origin.",403);
 const identity=await userIdentity(req);if(!identity)return fail("Church Office sign-in required.",401);
 if(Number(req.headers.get("content-length")||0)>5000)return fail("Task too large.",413);
 const id=req.nextUrl.searchParams.get("id");if(!isTaskId(id))return fail("Invalid task.",400);
 const input=validateTask(await req.json().catch(()=>null));if(!input)return fail("Check the task fields.",400);
 const base=table("church_office_tasks");if(!base)return fail("Task database unavailable.",503);
 const url=new URL(base);url.searchParams.set("id","eq."+id);
 try{
  const res=await fetch(url,{method:"PATCH",headers:{...publicHeaders(identity.token),Prefer:"return=representation"},body:JSON.stringify({...input,completed_at:input.status==="done"?new Date().toISOString():null,updated_at:new Date().toISOString()}),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!res.ok)return fail("Unable to update task.",503);
  const data=await res.json();if(!data?.length)return fail("Task not found.",404);
  return NextResponse.json(data[0],{headers});
 }catch{return fail("Unable to update task.",503)}
}

export const categories = {illness:"Illness & hospitalization",bereavement:"Bereavement",spiritual:"Spiritual guidance",family:"Marriage & family",hardship:"Financial hardship",homebound:"Homebound",visitor:"New visitor",transition:"Life transition",prayer:"Prayer",general:"General care"} as const;
export const caseStatuses = {new:"New",active:"Active",waiting:"Awaiting follow-up",ongoing:"Ongoing care",resolved:"Resolved",archived:"Archived"} as const;
export const visitKinds = {home:"Home",hospital:"Hospital",nursing_home:"Nursing home",phone:"Phone",church:"Church",other:"Other"} as const;
export const sharingLabels = {pastor:"Pastor only",prayer_team:"Prayer team",congregation:"Congregation"} as const;
export type CareRole = "pastor"|"caregiver";
export type CareCase={id:string;person_id:string|null;household_id:string|null;title:string;category:keyof typeof categories;status:keyof typeof caseStatuses;priority:"normal"|"high";assigned_to:string|null;confidentiality:"pastor"|"assigned"};
export type CareNote={id:string;case_id:string;body:string;created_at:string};
export type CareTask={id:string;case_id:string;title:string;due_date:string;status:"open"|"done"};
export type CareVisit={id:string;case_id:string;visit_date:string;kind:keyof typeof visitKinds;status:"scheduled"|"completed"|"cancelled"};
export type PrayerRequest={id:string;full_name:string;email:string;message:string;sharing_preference:keyof typeof sharingLabels;status:"new"|"reviewed"|"closed";created_at:string};
export type CareData={role:CareRole;cases:CareCase[];notes:CareNote[];tasks:CareTask[];visits:CareVisit[];prayers:PrayerRequest[];people:{id:string;first_name:string;last_name:string}[];households:{id:string;name:string}[];roster:{user_id:string;display_name:string;role:CareRole}[]};
export const uuid=(value:unknown):value is string=>typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const text=(v:unknown,max:number,min=0):v is string=>typeof v==="string"&&v.trim().length>=min&&v.length<=max;
const one=(v:unknown,values:readonly string[]):v is string=>typeof v==="string"&&values.includes(v);
const nullableId=(v:unknown)=>v===null||uuid(v);
const date=(v:unknown)=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export function record(value:unknown):Record<string,unknown>|null{return value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:null;}
export function validatePrayer(input:unknown){
 const v=record(input);
 if(!v||!text(v.full_name,120)||!text(v.email,254)||v.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)||!text(v.message,5000,1)||!one(v.sharing_preference,Object.keys(sharingLabels)))return null;
 return {full_name:v.full_name.trim(),email:v.email.trim(),message:v.message.trim(),sharing_preference:v.sharing_preference};
}
export function validateCareMutation(input:unknown,role:CareRole,method:"POST"|"PATCH"){
 const v=record(input); if(!v)return null;
 const {kind,id}=v; if(method==="PATCH"&&!uuid(id))return null;
 switch(kind){
 case "case":
  if(role!=="pastor"||!text(v.title,160,1)||!one(v.category,Object.keys(categories))||!one(v.status,Object.keys(caseStatuses))||!one(v.priority,["normal","high"])||!one(v.confidentiality,["pastor","assigned"])||!nullableId(v.person_id)||!nullableId(v.household_id)||!nullableId(v.assigned_to)||v.confidentiality==="assigned"&&!uuid(v.assigned_to))return null;
  return {table:"pastoral_care_cases",id,body:{title:v.title.trim(),category:v.category,status:v.status,priority:v.priority,confidentiality:v.confidentiality,person_id:v.person_id,household_id:v.household_id,assigned_to:v.assigned_to}};
 case "note":
  if(method!=="POST"||role!=="pastor"||!uuid(v.case_id)||!text(v.body,5000,1))return null;
  return {table:"pastoral_care_notes",id,body:{case_id:v.case_id,body:v.body.trim()}};
 case "task":
  if(method==="PATCH")return one(v.status,["open","done"])?{table:"pastoral_care_tasks",id,body:{status:v.status}}:null;
  if(!uuid(v.case_id)||!text(v.title,160,1)||!date(v.due_date))return null;
  return {table:"pastoral_care_tasks",id,body:{case_id:v.case_id,title:v.title.trim(),due_date:v.due_date}};
 case "visit":
  if(method==="PATCH")return one(v.status,["scheduled","completed","cancelled"])?{table:"pastoral_care_visits",id,body:{status:v.status}}:null;
  if(!uuid(v.case_id)||!date(v.visit_date)||!one(v.visit_kind,Object.keys(visitKinds)))return null;
  return {table:"pastoral_care_visits",id,body:{case_id:v.case_id,visit_date:v.visit_date,kind:v.visit_kind}};
 case "prayer":
  return method==="PATCH"&&role==="pastor"&&one(v.status,["new","reviewed","closed"])?{table:"pastoral_prayer_requests",id,body:{status:v.status}}:null;
 default:return null;
 }
}

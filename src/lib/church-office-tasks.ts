export const taskAreas=["general","hospitality","volunteers","sunday","events","communications","people","missions","worship"] as const;
export type TaskArea=typeof taskAreas[number];
export type ChurchTask={id:string;title:string;details:string;area:TaskArea;status:"open"|"in_progress"|"done";priority:"normal"|"high";due_date:string|null;assigned_to:string|null;created_by:string;completed_at:string|null;created_at:string;updated_at:string};
export type WorkSignal={id:string;title:string;detail:string;area:TaskArea;href:string;count:number;kind:"system"};
export const areaNames:Record<TaskArea,string>={general:"General",hospitality:"Hospitality",volunteers:"Volunteers",sunday:"Sunday",events:"Events",communications:"Communication",people:"People",missions:"Missions",worship:"Worship"};
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const uuid=(s:unknown)=>typeof s==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
export function validateTask(input:unknown,creating=false){
 if(!obj(input))return null;
 const title=typeof input.title==="string"?input.title.trim():"";
 const details=typeof input.details==="string"?input.details.trim():"";
 const area=input.area,status=input.status,priority=input.priority,due=input.due_date;
 const assigned=input.assigned_to;
 if(title.length<3||title.length>160||details.length>2000||!taskAreas.some(a=>a===area)||
 !["open","in_progress","done"].includes(String(status))||!["normal","high"].includes(String(priority))||
 !(due===null||(typeof due==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(due)&&!Number.isNaN(Date.parse(due+"T12:00:00Z"))))||
 !(assigned===null||uuid(assigned)))return null;
 // Creator, ID and timestamps are always controlled by the API.
 return {title,details,area:area as TaskArea,status:status as ChurchTask["status"],priority:priority as ChurchTask["priority"],due_date:due as string|null,assigned_to:assigned as string|null,...(creating?{}:{})};
}
export function isTaskId(value:unknown){return uuid(value)}
export function taskOverdue(task:ChurchTask,today:string){return task.status!=="done"&&!!task.due_date&&task.due_date<today}

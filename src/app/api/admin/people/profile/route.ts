import {NextRequest,NextResponse} from "next/server";
import {authorizedToken} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
import {validRecordId} from "@/lib/church-people";

const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});
type Table="church_people"|"church_households"|"ministry_participation"|"ministry_teams"|"ministry_shifts"|"event_registrations"|"church_events"|"volunteer_interests"|"church_volunteer_clearances";
async function rows(table:Table,token:string,filter:string,value:string,select:string,limit=500):Promise<Record<string,unknown>[]>{
 const base=publicApiUrl("/rest/v1/"+table);if(!base)throw new Error("Database unavailable.");
 const url=new URL(base);
 url.searchParams.set("select",select);
 url.searchParams.set(filter,"eq."+value);
 url.searchParams.set("limit",String(limit));
 const res=await fetch(url,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(12000)});
 if(!res.ok)throw new Error("Unable to load directory details.");
 const data:unknown=await res.json();
 if(!Array.isArray(data))throw new Error("Unexpected directory response.");
 return data as Record<string,unknown>[];
}
async function associated(table:Table,token:string,ids:string[],select:string):Promise<Record<string,unknown>[]>{
 if(!ids.length)return [];
 const base=publicApiUrl("/rest/v1/"+table);if(!base)throw new Error("Database unavailable.");
 const url=new URL(base);url.searchParams.set("select",select);
 url.searchParams.set("id","in.("+ids.join(",")+")");
 url.searchParams.set("limit","500");
 const res=await fetch(url,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(12000)});
 if(!res.ok)throw new Error("Unable to load related directory details.");
 const data:unknown=await res.json();
 if(!Array.isArray(data))throw new Error("Unexpected directory response.");
 return data as Record<string,unknown>[];
}
export async function GET(req:NextRequest){
 const token=await authorizedToken(req);if(!token)return fail("Church administrator sign-in required.",401);
 const id=req.nextUrl.searchParams.get("id")||"";
 if(!validRecordId(id))return fail("Invalid person ID.",400);
 try {
  const people=await rows("church_people",token,"id",id,"id,first_name,last_name,email,phone,person_status,household_role,household_id,communication_opt_in,archived,created_at",1);
  if(!people.length)return fail("Person not found.",404);
  const person=people[0];
  const [households,participation,registrations,volunteers,clearances]=await Promise.all([
   person.household_id?rows("church_households",token,"id",String(person.household_id),"id,name,email,phone,address_line1,address_line2,city,state,postal_code,active",1):Promise.resolve([]),
   rows("ministry_participation",token,"person_id",id,"id,team_id,person_id,team_role,status,created_at"),
   rows("event_registrations",token,"person_id",id,"id,event_id,attendee_name,attendee_email,checked_in_at,created_at"),
   rows("volunteer_interests",token,"person_id",id,"id,full_name,email,interest,status,background_check_self_report,created_at"),
   rows("church_volunteer_clearances",token,"person_id",id,"id,person_id,check_type,status,submitted_on,verified_on,expires_on,provider,external_reference,reviewed_by,created_at,updated_at")
  ]);
  const teamIds=[...new Set(participation.map(x=>String(x.team_id)).filter(validRecordId))];
  const [teams,shifts,events,members]=await Promise.all([
   associated("ministry_teams",token,teamIds,"id,name,category,active"),
   Promise.all(participation.map(p=>rows("ministry_shifts",token,"participation_id",String(p.id),"id,participation_id,starts_at,ends_at,location,status"))).then(list=>list.flat()),
   associated("church_events",token,[...new Set(registrations.map(x=>String(x.event_id)).filter(validRecordId))],"id,title,starts_at,location"),
   person.household_id?rows("church_people",token,"household_id",String(person.household_id),"id,first_name,last_name,household_role,archived"):Promise.resolve([])
  ]);
  return NextResponse.json({person,household:households[0]||null,householdMembers:members,participation,teams,shifts,registrations,events,volunteers,clearances},{headers});
 }catch{return fail("Unable to retrieve the person profile.",503);}
}

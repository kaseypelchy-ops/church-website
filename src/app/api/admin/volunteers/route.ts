import {NextRequest,NextResponse} from "next/server";
import {sameOrigin,authorizedToken} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
import {volunteerStatuses} from "@/lib/volunteers";
const headers={"Cache-Control":"private, no-store"};
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function GET(request:NextRequest){
 const token=await authorizedToken(request);if(!token)return fail("Administrator sign-in required.",401);
 const url=publicApiUrl("/rest/v1/volunteer_interests");if(!url)return fail("Volunteer data unavailable.",503);
 const endpoint=new URL(url);endpoint.searchParams.set("select","id,person_id,full_name,email,interest,availability,message,status,staff_notes,background_check_self_report,created_at,updated_at");
 endpoint.searchParams.set("order","created_at.desc,id.desc");endpoint.searchParams.set("limit","1000");
 try{
 const response=await fetch(endpoint,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(15000)});
 if(!response.ok)return fail("Unable to load volunteer interests.",503);
 const rows:unknown=await response.json();if(!Array.isArray(rows))return fail("Unable to load volunteer interests.",503);
 return NextResponse.json(rows,{headers});
 }catch{return fail("Unable to load volunteer interests.",503);}
}
export async function PATCH(request:NextRequest){
 if(!sameOrigin(request))return fail("Invalid origin.",403);
 const token=await authorizedToken(request);if(!token)return fail("Administrator sign-in required.",401);
 const data:unknown=await request.json().catch(()=>null);
 if(!data||typeof data!=="object"||Array.isArray(data))return fail("Invalid update.",400);
 const item=data as Record<string,unknown>;
 if(typeof item.id!=="string"||!uuid.test(item.id)||typeof item.status!=="string"||!(item.status in volunteerStatuses)||
 typeof item.staff_notes!=="string"||item.staff_notes.length>5000)return fail("Invalid status or notes.",400);
 const url=publicApiUrl("/rest/v1/volunteer_interests");if(!url)return fail("Volunteer data unavailable.",503);
 const endpoint=new URL(url);endpoint.searchParams.set("id","eq."+item.id);endpoint.searchParams.set("select","id,status,staff_notes");
 try{
 const response=await fetch(endpoint,{method:"PATCH",headers:{...publicHeaders(token),Prefer:"return=representation"},
 body:JSON.stringify({status:item.status,staff_notes:item.staff_notes}),cache:"no-store",signal:AbortSignal.timeout(10000)});
 if(!response.ok)return fail("Unable to save volunteer interest.",503);
 const rows:unknown=await response.json();
 if(!Array.isArray(rows)||rows.length!==1)return fail("Record not found or access denied.",404);
 return NextResponse.json({ok:true},{headers});
 }catch{return fail("Unable to save volunteer interest.",503);}
}

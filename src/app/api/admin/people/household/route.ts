import {NextRequest,NextResponse} from "next/server";
import {authorizedToken} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
import {validRecordId} from "@/lib/church-people";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});
async function getRows(table:string,token:string,filter:string,id:string,fields:string){
 const base=publicApiUrl("/rest/v1/"+table);
 if(!base)throw new Error("Storage not configured.");
 const url=new URL(base);
 url.searchParams.set("select",fields);
 url.searchParams.set(filter,"eq."+id);
 url.searchParams.set("limit","1000");
 const response=await fetch(url,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw new Error("Storage request failed.");
 const data:unknown=await response.json();
 if(!Array.isArray(data))throw new Error("Unexpected storage response.");
 return data;
}
export async function GET(req:NextRequest){
 const token=await authorizedToken(req);
 if(!token)return fail("Administrator sign-in required.",401);
 const id=req.nextUrl.searchParams.get("id")||"";
 if(!validRecordId(id))return fail("Invalid household ID.",400);
 try{
  const households=await getRows("church_households",token,"id",id,"id,name,email,phone,address_line1,address_line2,city,state,postal_code,active");
  if(!households.length)return fail("Household not found.",404);
  const members=await getRows("church_people",token,"household_id",id,"id,household_id,first_name,last_name,email,phone,person_status,household_role,communication_opt_in,archived");
  return NextResponse.json({household:households[0],members},{headers});
 }catch{return fail("Unable to load household profile.",503);}
}

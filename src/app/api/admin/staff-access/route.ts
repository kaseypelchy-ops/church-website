import {NextRequest,NextResponse} from "next/server";
import {officeSession,sameOrigin} from "@/lib/event-admin";
import {allowed,validRoleList} from "@/lib/church-office-access";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});
async function rpc(token:string,name:string,body:object){
 const url=publicApiUrl("/rest/v1/rpc/"+name);
 if(!url)return fail("Access management unavailable.",503);
 try{
  const res=await fetch(url,{method:"POST",headers:publicHeaders(token),body:JSON.stringify(body),cache:"no-store",signal:AbortSignal.timeout(12000)});
  const result=await res.json().catch(()=>null);
  if(!res.ok){
   const message=typeof result?.message==="string"?result.message:"";
   const safe=["No verified account found","You cannot change your own role or deactivate your own account","Invalid role or name"].includes(message)?message:"Access change denied or unavailable.";
   return fail(safe,res.status===403?403:400);
  }
  return NextResponse.json(result??{ok:true},{headers});
 }catch{return fail("Access management unavailable.",503);}
}
export async function GET(req:NextRequest){
 const session=await officeSession(req);
 if(!session||!allowed(session.access,"admin"))return fail("System administrator access required.",403);
 if(req.nextUrl.searchParams.get("history")==="1"){
  const url=publicApiUrl("/rest/v1/church_office_access_log?select=*&order=changed_at.desc&limit=50");
  if(!url)return fail("Access history unavailable.",503);
  try{const res=await fetch(url,{headers:publicHeaders(session.token),cache:"no-store",signal:AbortSignal.timeout(12000)});if(!res.ok)return fail("Access history unavailable.",503);return NextResponse.json(await res.json(),{headers});}
  catch{return fail("Access history unavailable.",503);}
 }
 return rpc(session.token,"church_office_list_staff_v2",{});
}
export async function POST(req:NextRequest){
 if(!sameOrigin(req))return fail("Invalid origin.",403);
 const session=await officeSession(req);
 if(!session||!allowed(session.access,"admin"))return fail("System administrator access required.",403);
 if(Number(req.headers.get("content-length")||0)>5000)return fail("Request too large.",413);
 const value=await req.json().catch(()=>null);
 if(!value||typeof value!=="object")return fail("Invalid request.",400);
 if(value.action==="revoke_test"){
  if(typeof value.user_id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.user_id))return fail("Invalid account.",400);
  return rpc(session.token,"church_office_revoke_test_access",{target:value.user_id});
 }
 const {email,display_name,roles,active}=value;
 if(typeof email!=="string"||email.length>320||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof display_name!=="string"||!display_name.trim()||display_name.length>120||!validRoleList(roles)||typeof active!=="boolean")return fail("Check account email, name and roles.",400);
 return rpc(session.token,"church_office_assign_staff_v2",{account_email:email.trim(),staff_name:display_name.trim(),staff_roles:roles,staff_active:active});
}

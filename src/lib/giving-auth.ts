import {NextRequest} from "next/server";
import {allowed} from "@/lib/church-office-access";
import {officeSession} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
export type FinanceRole="finance_admin"|"treasurer"|"finance_viewer";
export async function financeSession(req:NextRequest):Promise<{token:string;role:FinanceRole}|null>{
 const session=await officeSession(req);
 if(!session||!allowed(session.access,"finance"))return null;
 const {token,access}=session;
 try{
  const base=publicApiUrl("/rest/v1/giving_finance_users");
  if(!base)return null;
  const url=new URL(base);url.searchParams.set("select","role");url.searchParams.set("user_id","eq."+access.user_id);url.searchParams.set("limit","1");
  const response=await fetch(url,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(10000)});
  if(!response.ok)return null;
  const rows=await response.json() as {role:FinanceRole}[];
  const role=rows[0]?.role;
  return role==="finance_admin"||role==="treasurer"||role==="finance_viewer"?{token,role}:null;
 }catch{return null;}
}


import {NextRequest} from "next/server";
import {ACCESS_COOKIE} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders,supabaseConfigured} from "@/lib/church-events";
export type FinanceRole="finance_admin"|"treasurer"|"finance_viewer";
export async function financeSession(req:NextRequest):Promise<{token:string;role:FinanceRole}|null>{
 const token=req.cookies.get(ACCESS_COOKIE)?.value;
 if(!token||!supabaseConfigured())return null;
 const userUrl=publicApiUrl("/auth/v1/user");
 if(!userUrl)return null;
 try {
  const res=await fetch(userUrl,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(10000)});
  if(!res.ok)return null;
  const user=await res.json() as {id?:string};
  if(!user.id)return null;
  const base=publicApiUrl("/rest/v1/giving_finance_users");
  if(!base)return null;
  const url=new URL(base);url.searchParams.set("select","role");url.searchParams.set("user_id","eq."+user.id);url.searchParams.set("limit","1");
  const access=await fetch(url,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(10000)});
  if(!access.ok)return null;
  const rows=await access.json() as {role:FinanceRole}[];
  const role=rows[0]?.role;
  return role==="finance_admin"||role==="treasurer"||role==="finance_viewer"?{token,role}:null;
 }catch{return null;}
}

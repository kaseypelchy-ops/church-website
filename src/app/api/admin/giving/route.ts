import {NextRequest,NextResponse} from "next/server";
import {financeSession} from "@/lib/giving-auth";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
export async function GET(req:NextRequest){
 const session=await financeSession(req);
 if(!session)return NextResponse.json({error:"Finance authorization required."},{status:403,headers});
 const base=publicApiUrl("/rest/v1/giving_import_batches");
 if(!base)return NextResponse.json({error:"Database unavailable."},{status:503,headers});
 const url=new URL(base);url.searchParams.set("select","id,filename,status,row_count,created_at");
 url.searchParams.set("order","created_at.desc");url.searchParams.set("limit","20");
 try{
 const res=await fetch(url,{headers:publicHeaders(session.token),cache:"no-store",signal:AbortSignal.timeout(12000)});
 if(!res.ok)return NextResponse.json({error:"Unable to load finance records."},{status:503,headers});
 const batches=await res.json();
 return NextResponse.json({role:session.role,batches},{headers});
 }catch{return NextResponse.json({error:"Finance service unavailable."},{status:503,headers});}
}

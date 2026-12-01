import {NextRequest,NextResponse} from "next/server";
import {financeSession} from "@/lib/giving-auth";
import {sameOrigin} from "@/lib/event-admin";
import {parseCsv} from "@/lib/giving-csv";
const headers={"Cache-Control":"private, no-store"};
export async function POST(req:NextRequest){
 if(!sameOrigin(req))return NextResponse.json({error:"Invalid origin."},{status:403,headers});
 const session=await financeSession(req);
 if(!session||session.role==="finance_viewer")return NextResponse.json({error:"Finance import permission required."},{status:403,headers});
 if(Number(req.headers.get("content-length")||0)>1024*1024)return NextResponse.json({error:"Preview file must be less than 1 MB."},{status:413,headers});
 try{
  const data=await req.text();
  if(data.length>1024*1024)return NextResponse.json({error:"Preview file must be less than 1 MB."},{status:413,headers});
  const preview=parseCsv(data);
  return NextResponse.json({preview,notice:"Preview only. No donations have been imported."},{headers});
 }catch(err){return NextResponse.json({error:err instanceof Error?err.message:"Invalid CSV."},{status:400,headers});}
}

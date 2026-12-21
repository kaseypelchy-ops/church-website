import {NextRequest,NextResponse} from "next/server";
import {sameOrigin} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
import {record,validatePrayer} from "@/lib/pastoral-care";
const headers={"Cache-Control":"no-store"};
export async function POST(req:NextRequest){
 if(!sameOrigin(req))return NextResponse.json({error:"Invalid request origin."},{status:403,headers});
 if(Number(req.headers.get("content-length")??0)>20000)return NextResponse.json({error:"Request too large."},{status:413,headers});
 const body=await req.json().catch(()=>null);
 if(record(body)?.website)return NextResponse.json({ok:true},{headers});
 const details=validatePrayer(body);
 if(!details)return NextResponse.json({error:"Check your request and contact information."},{status:400,headers});
 const url=publicApiUrl("/rest/v1/pastoral_prayer_requests");
 if(!url)return NextResponse.json({error:"Prayer requests are unavailable."},{status:503,headers});
 try{
  const res=await fetch(url,{method:"POST",headers:{...publicHeaders(),Prefer:"return=minimal"},body:JSON.stringify(details),cache:"no-store",signal:AbortSignal.timeout(10000)});
  if(res.ok)return NextResponse.json({ok:true},{headers});
 }catch{}
 return NextResponse.json({error:"Unable to submit your prayer request right now."},{status:503,headers});
}

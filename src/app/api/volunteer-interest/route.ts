import {NextRequest,NextResponse} from "next/server";
import {sameOrigin} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
import {validateVolunteer} from "@/lib/volunteers";
const headers={"Cache-Control":"no-store"};
export async function POST(request:NextRequest){
 if(!sameOrigin(request)) return NextResponse.json({error:"Invalid origin."},{status:403,headers});
 if(Number(request.headers.get("content-length")??0)>7000) return NextResponse.json({error:"Submission too large."},{status:413,headers});
 const body:unknown=await request.json().catch(()=>null);
 if(body && typeof body==="object" && !Array.isArray(body) && (body as Record<string,unknown>).website)
  return NextResponse.json({ok:true},{headers});
 const details=validateVolunteer(body);
 if(!details)return NextResponse.json({error:"Check the required fields and try again."},{status:400,headers});
 const url=publicApiUrl("/rest/v1/volunteer_interests");
 if(!url)return NextResponse.json({error:"Volunteer signup is temporarily unavailable."},{status:503,headers});
 try {
  const response=await fetch(url,{method:"POST",headers:{...publicHeaders(),Prefer:"return=minimal"},
   body:JSON.stringify(details),cache:"no-store",signal:AbortSignal.timeout(10000)});
  if(!response.ok)return NextResponse.json({error:"Unable to save your interest. Please try again."},{status:503,headers});
  return NextResponse.json({ok:true},{headers});
 }catch{return NextResponse.json({error:"Unable to save your interest. Please try again."},{status:503,headers});}
}

import {NextRequest,NextResponse} from "next/server";
import {officeSession} from "@/lib/event-admin";
const headers={"Cache-Control":"private, no-store"};
export async function GET(req:NextRequest){
 const session=await officeSession(req);
 if(!session)return NextResponse.json({error:"Church Office sign-in required."},{status:401,headers});
 return NextResponse.json(session.access,{headers});
}

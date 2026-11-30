import {NextRequest,NextResponse} from "next/server";
import {authorizedToken,sameOrigin} from "@/lib/event-admin";
import {publicHeaders,publicApiUrl} from "@/lib/church-events";
import {validName,BUCKET} from "@/lib/church-media";
export async function DELETE(req:NextRequest,{params}:{params:Promise<{name:string}>}){
 if(!sameOrigin(req))return NextResponse.json({error:"Invalid origin."},{status:403});
 const token=await authorizedToken(req);if(!token)return NextResponse.json({error:"Sign in required."},{status:401});
 const {name}=await params;if(!validName.test(name))return NextResponse.json({error:"Invalid image."},{status:400});
 const endpoint=publicApiUrl("/storage/v1/object/"+BUCKET+"/"+name);if(!endpoint)return NextResponse.json({error:"Storage unavailable."},{status:503});
 try{const response=await fetch(endpoint,{method:"DELETE",headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(12000)});
 if(!response.ok)return NextResponse.json({error:"Unable to delete image."},{status:503});
 return NextResponse.json({ok:true},{headers:{"Cache-Control":"private, no-store"}});}catch{return NextResponse.json({error:"Unable to delete image."},{status:503});}
}

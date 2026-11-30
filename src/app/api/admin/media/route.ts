import {NextRequest,NextResponse} from "next/server";
import {authorizedToken,sameOrigin} from "@/lib/event-admin";
import {publicHeaders,publicApiUrl} from "@/lib/church-events";
import {fileMime,MAX_MEDIA_BYTES,BUCKET,mediaUrl} from "@/lib/church-media";
import type {ChurchMedia} from "@/lib/church-media";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});
export async function GET(req:NextRequest){
 const token=await authorizedToken(req);if(!token)return fail("Administrator sign-in required.",401);
 const endpoint=publicApiUrl("/storage/v1/object/list/"+BUCKET);if(!endpoint)return fail("Storage unavailable.",503);
 try{
  const response=await fetch(endpoint,{method:"POST",headers:publicHeaders(token),body:JSON.stringify({prefix:"",limit:100,offset:0}),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!response.ok){console.error("Church media storage list returned HTTP",response.status);return fail("Media storage could not list images. Please try again.",503);}
  const rows:unknown=await response.json();if(!Array.isArray(rows))return fail("Media response invalid.",503);
  const items:ChurchMedia[]=rows.flatMap((row:unknown)=>{
   if(!row||typeof row!=="object")return [];
   const x=row as Record<string,unknown>,name=typeof x.name==="string"?x.name:"",url=mediaUrl(name);
   if(!url)return [];
   const meta=x.metadata&&typeof x.metadata==="object"?x.metadata as Record<string,unknown>:null;
   return [{name,url,created_at:typeof x.created_at==="string"?x.created_at:null,size:typeof meta?.size==="number"?meta.size:null}];
  });
  return NextResponse.json(items,{headers});
 }catch{return fail("Unable to load images.",503);}
}
export async function POST(req:NextRequest){
 if(!sameOrigin(req))return fail("Invalid origin.",403);
 const token=await authorizedToken(req);if(!token)return fail("Administrator sign-in required.",401);
 if(Number(req.headers.get("content-length")||0)>MAX_MEDIA_BYTES+100000)return fail("File is too large.",413);
 const form=await req.formData().catch(()=>null),file=form?.get("file");
 if(!(file instanceof File)||file.size<10||file.size>MAX_MEDIA_BYTES)return fail("Choose an image up to 4 MB.",400);
 const bytes=new Uint8Array(await file.arrayBuffer()),mime=fileMime(bytes);
 if(!mime||mime!==file.type)return fail("Only verified JPEG, PNG or WebP files are accepted.",400);
 const suffix=mime==="image/jpeg"?"jpg":mime==="image/png"?"png":"webp",name=crypto.randomUUID()+"."+suffix;
 const endpoint=publicApiUrl("/storage/v1/object/"+BUCKET+"/"+name),url=mediaUrl(name);
 if(!endpoint||!url)return fail("Storage unavailable.",503);
 try{
  const response=await fetch(endpoint,{method:"POST",headers:{...publicHeaders(token),"Content-Type":mime,"x-upsert":"false"},body:bytes,cache:"no-store",signal:AbortSignal.timeout(20000)});
  if(!response.ok)return fail("Upload failed. Check staff permissions.",503);
  return NextResponse.json({name,url,created_at:new Date().toISOString(),size:file.size} satisfies ChurchMedia,{status:201,headers});
 }catch{return fail("Upload failed.",503);}
}

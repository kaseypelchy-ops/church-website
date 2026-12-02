import {NextRequest,NextResponse} from "next/server";
import {authorizedToken,sameOrigin} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
import {isChurchWorkspace} from "@/lib/church-office-workspaces";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});
async function signedIn(req:NextRequest){
 const token=await authorizedToken(req);if(!token)return null;
 const endpoint=publicApiUrl("/auth/v1/user");if(!endpoint)return null;
 const res=await fetch(endpoint,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(12000)}).catch(()=>null);
 if(!res?.ok)return null;
 const user=await res.json() as {id?:string};return user.id?{token,userId:user.id}:null;
}
export async function GET(req:NextRequest){
 const identity=await signedIn(req);if(!identity)return fail("Administrator sign-in required.",401);
 const endpoint=publicApiUrl("/rest/v1/church_office_preferences");if(!endpoint)return fail("Preferences unavailable.",503);
 const url=new URL(endpoint);url.searchParams.set("select","workspace");url.searchParams.set("user_id","eq."+identity.userId);url.searchParams.set("limit","1");
 try{const response=await fetch(url,{headers:publicHeaders(identity.token),cache:"no-store",signal:AbortSignal.timeout(12000)});
 if(!response.ok)return fail("Unable to load workspace.",503);
 const rows=await response.json() as {workspace?:unknown}[];
 return NextResponse.json({workspace:isChurchWorkspace(rows[0]?.workspace)?rows[0].workspace:"all"},{headers});
 }catch{return fail("Unable to load workspace.",503);}
}
export async function PUT(req:NextRequest){
 if(!sameOrigin(req))return fail("Invalid origin.",403);
 const identity=await signedIn(req);if(!identity)return fail("Administrator sign-in required.",401);
 const body=await req.json().catch(()=>null);
 if(!body||typeof body!=="object"||Array.isArray(body)||!isChurchWorkspace((body as {workspace?:unknown}).workspace))return fail("Invalid workspace.",400);
 const workspace=(body as {workspace:string}).workspace;
 const endpoint=publicApiUrl("/rest/v1/church_office_preferences");if(!endpoint)return fail("Preferences unavailable.",503);
 try{const response=await fetch(endpoint,{method:"POST",headers:{...publicHeaders(identity.token),Prefer:"resolution=merge-duplicates,return=representation"},body:JSON.stringify({user_id:identity.userId,workspace,updated_at:new Date().toISOString()}),cache:"no-store",signal:AbortSignal.timeout(12000)});
 if(!response.ok)return fail("Unable to save workspace.",503);
 return NextResponse.json({workspace},{headers});
 }catch{return fail("Unable to save workspace.",503);}
}

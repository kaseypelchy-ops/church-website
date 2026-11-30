import {NextRequest,NextResponse} from "next/server";
import {authorizedToken,sameOrigin} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
import {validateBulletin} from "@/lib/bulletins";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type Props={params:Promise<{id:string}>};
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});
async function ctx(req:NextRequest,props:Props){const {id}=await props.params;if(!uuid.test(id))return null;const token=await authorizedToken(req);if(!token)return null;const base=publicApiUrl("/rest/v1/church_bulletins");if(!base)return null;const url=new URL(base);url.searchParams.set("id","eq."+id);url.searchParams.set("select","*");return {url,token};}
export async function PATCH(req:NextRequest,props:Props){
 if(!sameOrigin(req))return fail("Invalid origin.",403);
 const data=await ctx(req,props);if(!data)return fail("Access denied or invalid bulletin.",401);
 if(Number(req.headers.get("content-length")||0)>110000)return fail("Bulletin too large.",413);
 const value=validateBulletin(await req.json().catch(()=>null));if(!value)return fail("Check bulletin fields and links.",400);
 try{const res=await fetch(data.url,{method:"PATCH",headers:{...publicHeaders(data.token),Prefer:"return=representation"},body:JSON.stringify(value),cache:"no-store",signal:AbortSignal.timeout(12000)});
 if(!res.ok)return fail("Unable to save bulletin.",503);const rows:unknown=await res.json();
 if(!Array.isArray(rows)||!rows[0])return fail("Bulletin not found.",404);return NextResponse.json(rows[0],{headers});}catch{return fail("Unable to save bulletin.",503);}
}
export async function DELETE(req:NextRequest,props:Props){
 if(!sameOrigin(req))return fail("Invalid origin.",403);const data=await ctx(req,props);if(!data)return fail("Access denied or invalid bulletin.",401);
 try{const res=await fetch(data.url,{method:"DELETE",headers:{...publicHeaders(data.token),Prefer:"return=minimal"},cache:"no-store",signal:AbortSignal.timeout(12000)});if(!res.ok)return fail("Unable to delete bulletin.",503);return NextResponse.json({ok:true},{headers});}
 catch{return fail("Unable to delete bulletin.",503);}
}

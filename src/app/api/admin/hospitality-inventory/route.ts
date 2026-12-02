import {NextRequest,NextResponse} from "next/server";
import {authorizedToken,sameOrigin} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
import {validateInventoryItem,validateInventoryChange} from "@/lib/hospitality-inventory";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});
const uuid=(v:string|null)=>Boolean(v&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v));
const endpoint=(table:string)=>publicApiUrl("/rest/v1/"+table);
export async function GET(req:NextRequest){
 const token=await authorizedToken(req);if(!token)return fail("Church Office sign-in required.",401);
 const type=req.nextUrl.searchParams.get("type")==="history"?"history":"items";
 const base=endpoint(type==="history"?"hospitality_inventory_movements":"hospitality_inventory_items");
 if(!base)return fail("Inventory database unavailable.",503);
 const url=new URL(base);url.searchParams.set("select","*");url.searchParams.set("limit",type==="history"?"100":"1000");
 url.searchParams.set("order",type==="history"?"created_at.desc":"name.asc");
 if(type==="history"){
  const id=req.nextUrl.searchParams.get("item_id");if(!uuid(id))return fail("Choose an item to view its history.",400);
  url.searchParams.set("item_id","eq."+id);
 }
 try{
  const res=await fetch(url,{headers:publicHeaders(token),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!res.ok)return fail("Unable to load inventory. Verify database access.",503);
  return NextResponse.json(await res.json(),{headers});
 }catch{return fail("Inventory is temporarily unavailable.",503)}
}
export async function POST(req:NextRequest){
 if(!sameOrigin(req))return fail("Invalid origin.",403);
 const token=await authorizedToken(req);if(!token)return fail("Church Office sign-in required.",401);
 if(Number(req.headers.get("content-length")||0)>5000)return fail("Inventory entry is too large.",413);
 const input=validateInventoryItem(await req.json().catch(()=>null));
 if(!input)return fail("Check the supply name, category and stock levels.",400);
 const base=endpoint("hospitality_inventory_items");if(!base)return fail("Inventory unavailable.",503);
 try{
  const res=await fetch(base,{method:"POST",headers:{...publicHeaders(token),Prefer:"return=representation"},body:JSON.stringify({...input,quantity:0}),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!res.ok)return fail(res.status===409?"An active item with that name already exists.": "Could not add this supply.",res.status===409?409:503);
  const data=await res.json();return NextResponse.json(data[0],{status:201,headers});
 }catch{return fail("Could not add this supply.",503)}
}
export async function PATCH(req:NextRequest){
 if(!sameOrigin(req))return fail("Invalid origin.",403);
 const token=await authorizedToken(req);if(!token)return fail("Church Office sign-in required.",401);
 if(Number(req.headers.get("content-length")||0)>5000)return fail("Inventory entry is too large.",413);
 const id=req.nextUrl.searchParams.get("id");if(!uuid(id))return fail("Invalid supply.",400);
 const input=validateInventoryItem(await req.json().catch(()=>null));
 if(!input)return fail("Check the supply fields.",400);
 const base=endpoint("hospitality_inventory_items");if(!base)return fail("Inventory unavailable.",503);
 const url=new URL(base);url.searchParams.set("id","eq."+id);
 try{
  const res=await fetch(url,{method:"PATCH",headers:{...publicHeaders(token),Prefer:"return=representation"},body:JSON.stringify({...input,updated_at:new Date().toISOString()}),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!res.ok)return fail(res.status===409?"An active item with that name already exists.":"Could not update the supply.",res.status===409?409:503);
  const data=await res.json();if(!Array.isArray(data)||data.length!==1)return fail("Supply not found.",404);
  return NextResponse.json(data[0],{headers});
 }catch{return fail("Could not update the supply.",503)}
}
export async function PUT(req:NextRequest){
 if(!sameOrigin(req))return fail("Invalid origin.",403);
 const token=await authorizedToken(req);if(!token)return fail("Church Office sign-in required.",401);
 if(Number(req.headers.get("content-length")||0)>3000)return fail("Inventory entry is too large.",413);
 const id=req.nextUrl.searchParams.get("id");if(!uuid(id))return fail("Invalid supply.",400);
 const input=validateInventoryChange(await req.json().catch(()=>null));
 if(!input)return fail("Enter a nonzero whole-number stock adjustment.",400);
 const base=endpoint("rpc/adjust_hospitality_inventory");if(!base)return fail("Inventory unavailable.",503);
 try{
  const res=await fetch(base,{method:"POST",headers:publicHeaders(token),body:JSON.stringify({p_item_id:id,p_delta:input.delta,p_note:input.note}),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!res.ok)return fail("Could not change stock. Check the amount and current stock.",res.status===400?400:503);
  return NextResponse.json(await res.json(),{headers});
 }catch{return fail("Could not change stock.",503)}
}

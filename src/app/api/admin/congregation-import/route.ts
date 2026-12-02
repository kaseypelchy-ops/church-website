import {NextRequest,NextResponse} from "next/server";
import {authorizedToken,sameOrigin} from "@/lib/event-admin";
import {publicApiUrl,publicHeaders} from "@/lib/church-events";
import {IMPORT_COLUMNS,parseChurchCsv,type ImportRow,type ImportSummary} from "@/lib/church-congregation-import";

const headers={"Cache-Control":"private, no-store"};
function failure(error:string,status:number){return NextResponse.json({error},{status,headers});}
function validRows(rows:unknown):rows is ImportRow[]{
 if(!Array.isArray(rows)||rows.length<1||rows.length>250)return false;
 return rows.every(row=>row&&typeof row==="object"&&!Array.isArray(row)&&
  IMPORT_COLUMNS.every(key=>typeof (row as Record<string,unknown>)[key]==="string"));
}
export async function POST(req:NextRequest){
 if(!sameOrigin(req))return failure("Invalid request origin.",403);
 const token=await authorizedToken(req);
 if(!token)return failure("Church administrator sign-in required.",401);
 if(Number(req.headers.get("content-length")||0)>220000)return failure("Import exceeds 220 KB. Divide the file into smaller batches.",413);
 const input:unknown=await req.json().catch(()=>null);
 if(!input||typeof input!=="object"||Array.isArray(input))return failure("Invalid import data.",400);
 const body=input as Record<string,unknown>;
 if(typeof body.dry_run!=="boolean"||!validRows(body.rows))return failure("Select a validated CSV with 1–250 records.",400);
 // Re-validate all fields on the server even when the browser preview passed.
 const rows=body.rows;
 const csv=[IMPORT_COLUMNS.join(","),...rows.map(row=>IMPORT_COLUMNS.map(key=>'"'+row[key].replaceAll('"','""')+'"').join(","))].join("\n");
 const parsed=parseChurchCsv(csv);
 if(parsed.errors.length||parsed.rows.length!==rows.length)return failure(parsed.errors.slice(0,4).join(" ")||"Invalid CSV rows.",400);
 const endpoint=publicApiUrl("/rest/v1/rpc/church_import_congregation");
 if(!endpoint)return failure("Congregation importer unavailable.",503);
 try{
  const res=await fetch(endpoint,{
   method:"POST",headers:{...publicHeaders(token),Prefer:"return=representation"},
   body:JSON.stringify({p_rows:parsed.rows,p_dry_run:body.dry_run}),cache:"no-store",signal:AbortSignal.timeout(60000)
  });
  const data=await res.json().catch(()=>null);
  if(!res.ok){
   const code=typeof data?.code==="string"?data.code:"";
   if(code==="22023"||code==="23505"||code==="23503")return failure(typeof data?.message==="string"?data.message:"Conflicting or invalid records.",409);
   if(code==="42501")return failure("Import access denied. Sign in as an approved administrator.",403);
   return failure("Import could not be completed. No rows were committed. Review duplicates and try again.",503);
  }
  return NextResponse.json(data as ImportSummary,{headers});
 }catch{return failure("Import could not be completed. No rows were committed.",503);}
}

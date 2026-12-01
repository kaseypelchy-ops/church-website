"use client";
import Link from "next/link";
import {useEffect,useState,ChangeEvent} from "react";
type ImportBatch={id:string;filename:string;status:string;row_count:number;created_at:string};
type Preview={columns:string[];records:Record<string,string>[];errors:string[];rowCount:number};
export function GivingAdmin(){
 const [state,setState]=useState<"loading"|"authorized"|"denied"|"unavailable">("loading");
 const [role,setRole]=useState("");
 const [batches,setBatches]=useState<ImportBatch[]>([]);
 const [preview,setPreview]=useState<Preview|null>(null);
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 useEffect(()=>{let mounted=true;
 fetch("/api/admin/giving",{credentials:"same-origin",cache:"no-store"}).then(async res=>{
  const body=await res.json();
  if(!mounted)return;
  if(res.status===403){setState("denied");return;}
  if(!res.ok){setState("unavailable");setError(body.error||"Giving service unavailable.");return;}
  setRole(body.role);setBatches(body.batches);setState("authorized");
 }).catch(()=>{if(mounted)setState("unavailable");});
 return()=>{mounted=false};},[]);
 async function upload(event:ChangeEvent<HTMLInputElement>){
  const file=event.target.files?.[0];event.target.value="";setPreview(null);setError("");
  if(!file)return;
  if(file.size>1024*1024){setError("File exceeds 1 MB. Export a smaller date range.");return;}
  setBusy(true);
  try{
   const result=await fetch("/api/admin/giving/preview",{method:"POST",headers:{"Content-Type":"text/csv"},credentials:"same-origin",body:await file.text()});
   const data=await result.json();
   if(!result.ok)throw Error(data.error||"Unable to preview CSV.");
   setPreview(data.preview);
  }catch(err){setError(err instanceof Error?err.message:"Unable to preview CSV.");}
  finally{setBusy(false);}
 }
 return <div className="church-admin-wrap">
  <div className="church-admin-header"><p className="eyebrow dark">SALT & LIGHT CHURCH OFFICE</p><h1>Giving & Donations</h1>
   <p>Private financial management. Tithely remains the donation system of record.</p></div>
  <div className="church-admin-toolbar"><Link href="/admin">← Church administration</Link></div>
  {state==="loading"?<section className="church-admin-panel"><p role="status">Checking financial authorization…</p></section>:
  state==="denied"?<section className="church-admin-panel"><h2>Restricted financial area</h2><p>This section requires a separately assigned finance role. General church administrator access does not include donor giving information.</p><Link href="/admin">Return to Church Office</Link></section>:
  state==="unavailable"?<section className="church-admin-panel"><h2>Giving module is not ready</h2><p>{error||"The financial database or service is unavailable."}</p></section>:<>
   <section className="church-admin-panel"><h2>Giving system status</h2><p>Authorized finance role: <strong>{role.replaceAll("_"," ")}</strong></p>
   <p>Tithely connection: <strong>Not configured</strong>. Historical import: <strong>Not approved</strong>.</p>
   <p>No totals are displayed until historical records are imported and reconciled.</p></section>
   <section className="church-admin-panel"><h2>Tithely historical data preview</h2>
    <p>Use an official Tithely donation export. This tool validates CSV structure and shows up to 25 sample rows. It does not save donor information or alter donation history.</p>
    {role==="finance_viewer"?<p>Ask a Finance Admin or Treasurer to prepare an import.</p>:<label className="church-event-form">Choose a CSV export <input type="file" accept=".csv,text/csv" disabled={busy} onChange={upload}/></label>}
    {busy&&<p role="status">Validating CSV…</p>}
    {preview&&<><p role="status">{preview.rowCount} data rows found; {preview.columns.length} columns recognized.</p>
    {preview.errors.length>0&&<div role="alert"><strong>Rows requiring attention:</strong><ul>{preview.errors.map((msg,i)=><li key={i}>{msg}</li>)}</ul></div>}
    <p><strong>Detected columns:</strong> {preview.columns.join(", ")}</p>
    <p>Sample rows are parsed by the authorized server endpoint for this preview. Do not approve an import without field mapping and reconciliation.</p>
    <div style={{overflowX:"auto"}}><table><thead><tr>{preview.columns.slice(0,8).map(c=><th key={c} scope="col">{c}</th>)}</tr></thead><tbody>
    {preview.records.slice(0,5).map((r,i)=><tr key={i}>{preview.columns.slice(0,8).map(c=><td key={c}>{r[c]}</td>)}</tr>)}
    </tbody></table></div></>}
   </section>
   <section className="church-admin-panel"><h2>Historical import batches</h2>
   {batches.length===0?<p>No historical donations or import batches have been recorded.</p>:<ul>{batches.map(b=><li key={b.id}>{b.filename} — {b.status} ({b.row_count} rows)</li>)}</ul>}</section>
   <section className="church-admin-panel"><h2>Next implementation steps</h2><p>Confirm Tithely export columns, add duplicate-safe transaction mapping, reconcile historical totals, and enable reviewed imports. Statement generation remains in Tithely until the reconciliation process is approved.</p></section>
  </>}
  {error&&state==="authorized"&&<p className="church-admin-error" role="alert">{error}</p>}
 </div>;
}

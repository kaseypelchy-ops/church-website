"use client";
import Link from "next/link";
import {useState,type ChangeEvent} from "react";
import {IMPORT_COLUMNS,parseChurchCsv,sampleCsv,type ImportRow,type ImportSummary} from "@/lib/church-congregation-import";

const headings:Record<string,string>={
 first_name:"First",last_name:"Last",email:"Email",person_status:"Status",
 household_name:"Household",household_role:"Household role",teams:"Teams",team_role:"Team role"
};
const previewColumns=["first_name","last_name","email","person_status","household_name","household_role","teams","team_role"] as const;
function download(name:string,text:string){
 const blob=new Blob([text],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob);
 const a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function importRequest(rows:ImportRow[],dry_run:boolean):Promise<ImportSummary>{
 const response=await fetch("/api/admin/congregation-import",{
  method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",
  body:JSON.stringify({rows,dry_run}),cache:"no-store"
 });
 const json=await response.json().catch(()=>({error:"Import service is unavailable."}));
 if(!response.ok)throw new Error(typeof json.error==="string"?json.error:"Could not process import.");
 return json as ImportSummary;
}

export function CongregationImport(){
 const [filename,setFilename]=useState("");
 const [rows,setRows]=useState<ImportRow[]>([]);
 const [errors,setErrors]=useState<string[]>([]);
 const [preview,setPreview]=useState<ImportSummary|null>(null);
 const [result,setResult]=useState<ImportSummary|null>(null);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 async function changeFile(event:ChangeEvent<HTMLInputElement>){
  const file=event.target.files?.[0];setRows([]);setPreview(null);setResult(null);setErrors([]);setNotice("");
  if(!file)return;
  setFilename(file.name);
  if(file.size>160000){setErrors(["This file exceeds 160 KB. Split it into smaller batches."]);return;}
  try{
   const text=await file.text();const parsed=parseChurchCsv(text);
   setRows(parsed.rows);setErrors(parsed.errors);
  }catch{setErrors(["Unable to read this CSV. Export it again as UTF-8 CSV."]);}
 }
 async function previewImport(){
  setBusy(true);setErrors([]);setNotice("");setPreview(null);
  try{setPreview(await importRequest(rows,true));}
  catch(error){setErrors([error instanceof Error?error.message:"Import preview failed."]);}
  finally{setBusy(false);}
 }
 async function commitImport(){
  if(!preview||!window.confirm("Import "+rows.length+" congregation records, create missing teams, and associate members? Review the preview carefully before confirming."))return;
  setBusy(true);setErrors([]);setNotice("");
  try{
   const committed=await importRequest(rows,false);setResult(committed);setPreview(null);
   setNotice("Import completed. Review members and ministry teams before using these records in church operations.");
  }catch(error){setErrors([error instanceof Error?error.message:"Import failed."]);}
  finally{setBusy(false);}
 }
 const current=result||preview;
 return <div className="church-admin-wrap congregation-import">
  <header className="church-admin-header"><p className="eyebrow dark">CHURCH OFFICE / PEOPLE MANAGEMENT</p>
   <h1>Import congregation records</h1>
   <p>Bring members, families and ministry assignments into the church directory using a CSV. Preview matching and new records before saving.</p>
  </header>
  <div className="church-admin-toolbar"><Link href="/admin/people">← People &amp; households</Link><Link href="/admin/ministries">Ministry teams →</Link></div>
  <section className="church-admin-panel" aria-labelledby="import-instructions">
   <p className="congregation-import-eyebrow">STEP 1</p><h2 id="import-instructions">Prepare your spreadsheet</h2>
   <p>Download the example template, replace the sample names with your congregation, then save it as a CSV file. Each row represents one person. People in the same household should use the same household name.</p>
   <button type="button" className="salt-button salt-button--dark" onClick={()=>download("salt-light-congregation-template.csv",sampleCsv())}>Download CSV template</button>
   <div className="congregation-import-guide">
    <div><strong>Members &amp; families</strong><p>Include first and last name, email or household name, membership status, and a shared household name for families.</p></div>
    <div><strong>Teams &amp; volunteers</strong><p>Use the <code>teams</code> column to assign multiple teams: <code>Worship Team;Choir</code>. Missing team names are created automatically.</p></div>
    <div><strong>Consent</strong><p>Set <code>communication_opt_in</code> to <code>yes</code> only with documented permission. Otherwise use <code>no</code>.</p></div>
    <div><strong>Safe matching</strong><p>Existing people match by email (or name and household when no email); households and ministry teams match by their names. Ambiguous records stop the import.</p></div>
   </div>
  </section>
  <section className="church-admin-panel" aria-labelledby="upload-csv">
   <p className="congregation-import-eyebrow">STEP 2</p><h2 id="upload-csv">Upload &amp; review CSV</h2>
   <label className="congregation-import-file">Select congregation CSV
    <input type="file" accept=".csv,text/csv" onChange={changeFile}/>
   </label>
   {filename&&<p className="congregation-import-file-label">{filename} · {rows.length} valid rows</p>}
   {errors.length>0&&<div className="church-admin-error congregation-import-errors" role="alert"><strong>Review before continuing</strong><ul>{errors.map((error,i)=><li key={i}>{error}</li>)}</ul></div>}
   {rows.length>0&&errors.length===0&&<>
    <p className="congregation-import-helper">Check the records below. The template supports {IMPORT_COLUMNS.length} columns, including addresses, communication consent, household roles and team assignments.</p>
    <div className="congregation-import-table-scroll"><table className="congregation-import-table"><thead><tr><th>#</th>{previewColumns.map(key=><th key={key}>{headings[key]}</th>)}</tr></thead><tbody>{rows.slice(0,30).map((row,index)=><tr key={index}><td>{index+1}</td>{previewColumns.map(key=><td key={key}>{row[key]||"—"}</td>)}</tr>)}</tbody></table></div>
    {rows.length>30&&<p className="congregation-import-helper">Showing the first 30 of {rows.length} rows. All rows will be validated.</p>}
    <button type="button" className="salt-button salt-button--dark" disabled={busy} onClick={()=>void previewImport()}>{busy?"Checking records…":"Preview changes (no records saved)"}</button>
   </>}
  </section>
  {current&&<section className="church-admin-panel" aria-labelledby="import-summary">
   <p className="congregation-import-eyebrow">STEP 3</p><h2 id="import-summary">{result?"Import complete":"Review proposed changes"}</h2>
   <p>{result?"Records have been saved.":"These figures are a preview. No records have been saved yet."}</p>
   <div className="congregation-import-summary">
    {[
     ["People to create",current.people_created],["People matched",current.people_matched],
     ["Households to create",current.households_created],["Households matched",current.households_matched],
     ["Teams to create",current.teams_created],["Teams matched",current.teams_matched],
     ["Assignments to create",current.assignments_created],["Existing assignments",current.assignments_matched],
    ].map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}
   </div>
   <div className="congregation-import-table-scroll"><table className="congregation-import-table">
    <thead><tr><th>Row</th><th>Person</th><th>Action</th><th>Household</th><th>Teams</th></tr></thead>
    <tbody>{current.rows.map(item=><tr key={item.row}><td>{item.row}</td><td>{item.name}</td><td>{item.person}</td><td>{item.household||"—"}</td><td>{item.teams.map(team=>team.name+" ("+team.action+")").join(", ")||"—"}</td></tr>)}</tbody>
   </table></div>
   {!result&&<div className="congregation-import-confirm"><p><strong>Please review before importing:</strong> people will be linked to existing households and teams where matches are found. The import does not delete records. If any row fails during saving, the entire batch is rolled back.</p><button type="button" className="salt-button salt-button--dark" disabled={busy} onClick={()=>void commitImport()}>{busy?"Importing…":"Confirm and import "+rows.length+" people"}</button></div>}
  </section>}
  {notice&&<section className="church-admin-panel" role="status"><p>{notice}</p><div className="church-admin-toolbar"><Link href="/admin/people">Review people</Link><Link href="/admin/ministries">Review ministry teams</Link></div></section>}
  <p className="congregation-import-privacy">Staff-only import. CSV contents stay in the current browser session and are transmitted to the authenticated import endpoint. Do not upload sensitive pastoral notes or financial information.</p>
 </div>;
}

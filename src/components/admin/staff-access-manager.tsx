"use client";
import {useEffect,useState,type FormEvent} from "react";
import {officeRoles,rolePermissions,rolesFor,roleLabel,type OfficeRole,type StaffAccess} from "@/lib/church-office-access";
import {useOfficeAccess} from "./use-office-access";
const descriptions:Record<OfficeRole,string>={
 system_admin:"Manage users and all ordinary Church Office operations. No automatic pastoral or finance access.",
 pastor:"Pastoral care, confidential notes, prayer requests, read-only directory, Sunday and sermon preparation.",
 caregiver:"Assigned shareable pastoral cases, visits and follow-ups only. No private notes or prayer inbox.",
 office_staff:"Directory, events, volunteer administration, clearances, communications, supplies, bulletins and general tasks.",
 ministry_lead:"Church-wide volunteer coordination and handoffs, read-only directory and registration intake. Not limited to a single team.",
 hospitality:"Hospitality inventory and stock adjustments.",
 worship:"Sunday services, bulletins and media; no confidential pastoral records or sermon drafts.",
 finance:"Finance-only role reserved for the separate Giving module. Giving is currently on hold.",
};
const blank={email:"",display_name:"",roles:["office_staff"] as OfficeRole[],active:true};
type History={id:string;actor_id:string|null;target_id:string;previous_role:OfficeRole|null;new_role:OfficeRole;previous_additional_roles?:OfficeRole[]|null;new_additional_roles?:OfficeRole[];previous_active:boolean|null;new_active:boolean;previous_pastoral_test_access:boolean|null;new_pastoral_test_access:boolean;changed_at:string};
async function api(method="GET",body?:object,history=false){
 const res=await fetch("/api/admin/staff-access"+(history?"?history=1":""),{method,headers:{"Content-Type":"application/json"},credentials:"same-origin",cache:"no-store",body:body?JSON.stringify(body):undefined});
 const value=await res.json().catch(()=>null);if(!res.ok)throw Error(value?.error||"Unable to manage access.");return value;
}
export function StaffAccessManager(){
 const {access}=useOfficeAccess();
 const [history,setHistory]=useState<History[]>([]);
 const [rows,setRows]=useState<StaffAccess[]>([]),[draft,setDraft]=useState<typeof blank|null>(null),[editing,setEditing]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState("");
 useEffect(()=>{let alive=true;Promise.all([api(),api("GET",undefined,true)]).then(([v,h])=>{if(alive){setRows(v);setHistory(h)}}).catch(e=>{if(alive)setError(e.message)}).finally(()=>{if(alive)setLoading(false)});return()=>{alive=false}},[]);
 async function submit(e:FormEvent){
  e.preventDefault();if(!draft||busy||draft.roles.length===0)return;setBusy(true);setError("");setNotice("");
  try{await api("POST",draft);setRows(await api());setHistory(await api("GET",undefined,true));setDraft(null);setNotice("Access saved.");window.dispatchEvent(new Event("church-office-access-changed"));}
  catch(e){setError(e instanceof Error?e.message:"Unable to save access.");}finally{setBusy(false)}
 }
 async function removeTest(row:StaffAccess){
  if(!window.confirm("Remove temporary pastoral access for this account? This does not deactivate Church Office access."))return;
  setBusy(true);setError("");setNotice("");
  try{await api("POST",{action:"revoke_test",user_id:row.user_id});setRows(await api());setHistory(await api("GET",undefined,true));setNotice("Temporary pastoral access revoked.");window.dispatchEvent(new Event("church-office-access-changed"));}
  catch(e){setError(e instanceof Error?e.message:"Unable to revoke access.");}finally{setBusy(false)}
 }
 return <div className="church-admin-wrap church-task-center">
  <header className="church-admin-header"><p className="eyebrow dark">CHURCH OFFICE · ADMINISTRATION</p><h1>Staff Access</h1><p>Assign one or more roles to each verified individual account. Permissions are combined. Workspace preferences do not change permissions.</p></header>
  {error&&<p role="alert" className="church-admin-error">{error}</p>}{notice&&<p role="status" className="church-admin-notice">{notice}</p>}
  <section className="church-admin-panel">
   <div className="church-task-section-head"><h2>Authorized accounts</h2><button type="button" className="church-task-primary" disabled={busy||loading} onClick={()=>{setEditing(false);setDraft(blank)}}>+ Authorize account</button></div>
   {loading?<p>Loading accounts…</p>:rows.length===0?<p>No authorized accounts found.</p>:rows.map(row=><article className="church-task-manual" key={row.user_id}><div><h3>{row.display_name}{row.user_id===access?.user_id?" (you)":""}</h3><p>{row.email} · {roleLabel(row)} · {row.active?"Active":"Disabled"}</p>{row.pastoral_test_access&&<small>Temporary pastoral test access — fictional records only.</small>}</div><div className="church-task-actions">{row.pastoral_test_access&&<button disabled={busy} onClick={()=>removeTest(row)}>Revoke test access</button>}<button disabled={busy||!access||row.user_id===access.user_id} onClick={()=>{setEditing(true);setDraft({email:row.email,display_name:row.display_name,roles:rolesFor(row),active:row.active});}}>Edit access</button></div></article>)}
   {draft&&<form className="church-form" onSubmit={submit} style={{marginTop:22}}>
    <h3>{editing?"Edit access":"Authorize existing verified account"}</h3>
    <p>Create and verify an individual account in Supabase Authentication first. This form does not send invitations or set passwords.</p>
    <label>Email<input required type="email" maxLength={320} disabled={editing} value={draft.email} onChange={e=>setDraft({...draft,email:e.target.value})}/></label>
    <label>Display name<input required maxLength={120} value={draft.display_name} onChange={e=>setDraft({...draft,display_name:e.target.value})}/></label>
    <fieldset><legend>Roles</legend><p className="church-form-hint">Select every role this person needs. The first selected role is their primary role for display. Pastoral and finance access must be explicitly granted.</p>
    {Object.entries(officeRoles).map(([v,l])=>{const role=v as OfficeRole;return <label key={v} style={{display:"flex",alignItems:"flex-start",gap:10,marginBottom:12}}><input style={{width:"auto",marginTop:4}} type="checkbox" checked={draft.roles.includes(role)} onChange={e=>setDraft({...draft,roles:e.target.checked?[...draft.roles,role]:draft.roles.filter(r=>r!==role)})}/><span><strong>{l}</strong>{draft.roles[0]===role?" (primary)":""}<small style={{display:"block"}}>{descriptions[role]}</small></span></label>})}
    </fieldset>
    {draft.roles.length===0&&<p role="alert">Select at least one role.</p>}
    <label>Account status<select value={draft.active?"active":"disabled"} onChange={e=>setDraft({...draft,active:e.target.value==="active"})}><option value="active">Active</option><option value="disabled">Disabled</option></select></label>
    <div className="church-task-actions"><button type="submit" className="church-task-primary" disabled={busy||draft.roles.length===0}>{busy?"Saving…":"Save access"}</button><button type="button" disabled={busy} onClick={()=>setDraft(null)}>Cancel</button></div>
   </form>}
  </section>
  <section className="church-admin-panel"><h2>Recent access changes</h2>{history.length===0?<p>No role changes recorded yet.</p>:history.map(entry=><article className="church-task-manual" key={entry.id}><div><h3>{rows.find(r=>r.user_id===entry.target_id)?.display_name||"Former account"}</h3><p>{entry.previous_role?[entry.previous_role,...(entry.previous_additional_roles??[])].map(r=>officeRoles[r]).join(" + ")+" → ":""}{[entry.new_role,...(entry.new_additional_roles??[])].map(r=>officeRoles[r]).join(" + ")} · {entry.new_active?"Active":"Disabled"}{entry.previous_pastoral_test_access&&!entry.new_pastoral_test_access?" · Pastoral test access revoked":""}</p><small>{new Date(entry.changed_at).toLocaleString("en-US",{timeZone:"America/New_York"})} · Changed by {rows.find(r=>r.user_id===entry.actor_id)?.display_name||"Database administrator"}</small></div></article>)}</section>
  <section className="church-admin-panel"><h2>Role permissions</h2>{Object.entries(officeRoles).map(([key,name])=><article className="church-task-manual" key={key}><div><h3>{name}</h3><p>{descriptions[key as OfficeRole]}</p><small>{rolePermissions[key as OfficeRole].map(p=>p.replaceAll("_"," ")).join(" · ")}</small></div></article>)}</section>
 </div>;
}

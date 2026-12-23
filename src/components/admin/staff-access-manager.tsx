"use client";

import {useEffect,useRef,useState,type FormEvent} from "react";
import {officeRoles,rolePermissions,rolesFor,type OfficeRole,type StaffAccess} from "@/lib/church-office-access";
import {useOfficeAccess} from "./use-office-access";
import "./staff-access-manager.css";

const descriptions:Record<OfficeRole,string>={
 system_admin:"Staff access and ordinary church operations. No automatic pastoral or finance access.",
 pastor:"Pastoral cases, confidential notes, prayer requests, read-only directory and sermon preparation.",
 caregiver:"Assigned shareable cases, visits and follow-ups. No confidential notes or prayer inbox.",
 office_staff:"Directory, events, volunteers, clearances, communications, supplies and general tasks.",
 ministry_lead:"Church-wide volunteer coordination, handoffs, read-only directory and registrations.",
 hospitality:"Hospitality inventory and stock adjustments.",
 worship:"Sunday services, bulletins and media. No confidential pastoral notes or sermon drafts.",
 finance:"Reserved for the separate Giving module, which is currently on hold.",
};
const blank={email:"",display_name:"",roles:["office_staff"] as OfficeRole[],active:true};
type History={id:string;actor_id:string|null;target_id:string;previous_role:OfficeRole|null;new_role:OfficeRole;previous_additional_roles?:OfficeRole[]|null;new_additional_roles?:OfficeRole[];previous_active:boolean|null;new_active:boolean;previous_pastoral_test_access:boolean|null;new_pastoral_test_access:boolean;changed_at:string};
type Section="accounts"|"roles"|"history";
const sections:Record<Section,string>={accounts:"Accounts",roles:"Role permissions",history:"Access history"};

async function api(method="GET",body?:object,history=false){
 const res=await fetch("/api/admin/staff-access"+(history?"?history=1":""),{method,headers:{"Content-Type":"application/json"},credentials:"same-origin",cache:"no-store",body:body?JSON.stringify(body):undefined});
 const value=await res.json().catch(()=>null);
 if(!res.ok)throw Error(value?.error||"Unable to manage access.");
 return value;
}
function RoleTags({roles}:{roles:OfficeRole[]}){
 return <div className="staff-role-tags">{roles.map(role=><span className={"staff-role-tag"+(["pastor","finance","system_admin"].includes(role)?" staff-role-sensitive":"")} key={role}>{officeRoles[role]}</span>)}</div>;
}
function Status({active}:{active:boolean}){
 return <span className={"staff-status"+(active?" is-active":" is-disabled")}><span aria-hidden="true"/>{active?"Active":"Disabled"}</span>;
}
export function StaffAccessManager(){
 const {access}=useOfficeAccess();
 const [history,setHistory]=useState<History[]>([]);
 const [rows,setRows]=useState<StaffAccess[]>([]),[draft,setDraft]=useState<typeof blank|null>(null),[editing,setEditing]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [section,setSection]=useState<Section>("accounts");
 const [search,setSearch]=useState(""),[roleFilter,setRoleFilter]=useState<OfficeRole|"all">("all"),[statusFilter,setStatusFilter]=useState("all");
 const editorRef=useRef<HTMLElement>(null);
 useEffect(()=>{let alive=true;Promise.all([api(),api("GET",undefined,true)]).then(([v,h])=>{if(alive){setRows(v);setHistory(h)}}).catch(e=>{if(alive)setError(e.message)}).finally(()=>{if(alive)setLoading(false)});return()=>{alive=false}},[]);
 const editorOpen=!!draft;
 useEffect(()=>{if(editorOpen){editorRef.current?.scrollIntoView({block:"nearest",behavior:"smooth"});editorRef.current?.focus({preventScroll:true});}},[editing,editorOpen]);
 const visible=rows.filter(row=>{
  const roles=rolesFor(row);
  return (roleFilter==="all"||roles.includes(roleFilter))&&(statusFilter==="all"||row.active===(statusFilter==="active"))&&(!search.trim()||[row.display_name,row.email,...roles.map(role=>officeRoles[role])].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
 });
 function openEditor(row?:StaffAccess){
  if(draft&&!window.confirm("Discard unsaved access changes?"))return;
  setSection("accounts");setNotice("");setError("");setEditing(!!row);
  setDraft(row?{email:row.email,display_name:row.display_name,roles:rolesFor(row),active:row.active}:{...blank,roles:[...blank.roles]});
 }
 function changeSection(next:Section){if(next===section)return;if(draft&&!window.confirm("Discard unsaved access changes?"))return;setSection(next);setDraft(null);}
 async function submit(e:FormEvent){
  e.preventDefault();if(!draft||busy||draft.roles.length===0)return;setBusy(true);setError("");setNotice("");
  try{
   await api("POST",draft);setRows(await api());setHistory(await api("GET",undefined,true));
   setDraft(null);setNotice("Access saved.");window.dispatchEvent(new Event("church-office-access-changed"));
  }catch(e){setError(e instanceof Error?e.message:"Unable to save access.");}finally{setBusy(false)}
 }
 async function removeTest(row:StaffAccess){
  if(!window.confirm("Remove temporary pastoral access for this account? This does not deactivate Church Office access."))return;
  setBusy(true);setError("");setNotice("");
  try{await api("POST",{action:"revoke_test",user_id:row.user_id});setRows(await api());setHistory(await api("GET",undefined,true));setNotice("Temporary pastoral access revoked.");window.dispatchEvent(new Event("church-office-access-changed"));}
  catch(e){setError(e instanceof Error?e.message:"Unable to revoke access.");}finally{setBusy(false)}
 }
 return <div className="church-admin-wrap church-task-center staff-access">
  <header className="staff-page-heading">
   <div><h1>Staff Access</h1><p>Manage staff accounts and their Church Office permissions.</p></div>
   <button type="button" className="church-task-primary staff-add" disabled={busy||loading} onClick={()=>openEditor()}>+ Authorize account</button>
  </header>
  {error&&<p role="alert" className="church-admin-error">{error}</p>}
  {notice&&<p role="status" className="church-admin-notice">{notice}</p>}
  <div className="staff-section-nav" aria-label="Staff access sections">
   {(Object.entries(sections) as [Section,string][]).map(([id,label])=><button key={id} type="button" disabled={busy} aria-pressed={section===id} onClick={()=>changeSection(id)}>{label}{id==="accounts"&&!loading&&<span className="staff-tab-count">{rows.length}</span>}</button>)}
  </div>
  {section==="accounts"&&<>
   {draft&&<section className="church-admin-panel staff-editor" ref={editorRef} tabIndex={-1} aria-label={editing?"Edit account":"Authorize account"}>
    <div className="staff-editor-heading"><div><h2>{editing?"Edit account":"Authorize account"}</h2><p>{editing?"Update the roles and status of this account.":"Use an email already verified in Supabase Authentication."}</p></div><button type="button" disabled={busy} onClick={()=>setDraft(null)}>Close</button></div>
    <form className="church-form staff-form" onSubmit={submit}>
     <div className="staff-field-grid">
      <label>Email<input required type="email" maxLength={320} disabled={editing} value={draft.email} onChange={e=>setDraft({...draft,email:e.target.value})}/></label>
      <label>Display name<input required maxLength={120} value={draft.display_name} onChange={e=>setDraft({...draft,display_name:e.target.value})}/></label>
     </div>
     <fieldset className="staff-roles-fieldset">
      <legend>Roles <span>{draft.roles.length} selected</span></legend>
      <p className="church-form-hint">Permissions are combined. Pastoral and finance access must be explicitly granted.</p>
      <div className="staff-role-choices">
       {(Object.entries(officeRoles) as [OfficeRole,string][]).map(([role,label])=><label key={role} className={"staff-role-choice"+(draft.roles.includes(role)?" selected":"")}>
        <input type="checkbox" checked={draft.roles.includes(role)} onChange={e=>setDraft({...draft,roles:e.target.checked?[...draft.roles,role]:draft.roles.filter(r=>r!==role)})}/>
        <span><strong>{label}</strong><small>{descriptions[role]}</small></span>
       </label>)}
      </div>
      {draft.roles.length===0&&<p role="alert">Select at least one role.</p>}
     </fieldset>
     <div className="staff-field-grid">
      <label>Primary role<select value={draft.roles[0]??""} disabled={!draft.roles.length} onChange={e=>{const role=e.target.value as OfficeRole;if(draft.roles.includes(role))setDraft({...draft,roles:[role,...draft.roles.filter(r=>r!==role)]});}}>
       {draft.roles.length===0&&<option value="">Select roles first</option>}{draft.roles.map(role=><option key={role} value={role}>{officeRoles[role]}</option>)}
      </select><small>Display preference only. All selected roles grant access.</small></label>
      <label>Account status<select value={draft.active?"active":"disabled"} onChange={e=>setDraft({...draft,active:e.target.value==="active"})}><option value="active">Active</option><option value="disabled">Disabled</option></select></label>
     </div>
     <div className="staff-editor-footer"><button type="button" disabled={busy} onClick={()=>setDraft(null)}>Cancel</button><button type="submit" className="church-task-primary" disabled={busy||draft.roles.length===0}>{busy?"Saving…":"Save access"}</button></div>
    </form>
   </section>}
   <section className="church-admin-panel staff-directory">
    <div className="staff-panel-heading"><div><h2>Authorized accounts</h2><p>{loading?"Loading accounts…":rows.length+" total · "+rows.filter(row=>row.active).length+" active · "+rows.filter(row=>!row.active).length+" disabled"}</p></div></div>
    <div className="staff-filters">
     <label>Search accounts<input type="search" placeholder="Name or email" value={search} onChange={e=>setSearch(e.target.value)}/></label>
     <label>Role<select value={roleFilter} onChange={e=>setRoleFilter(e.target.value as OfficeRole|"all")}><option value="all">All roles</option>{Object.entries(officeRoles).map(([role,label])=><option key={role} value={role}>{label}</option>)}</select></label>
     <label>Status<select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">All statuses</option><option value="active">Active</option><option value="disabled">Disabled</option></select></label>
    </div>
    {loading?<p role="status" className="staff-empty">Loading accounts…</p>:visible.length===0?<p className="staff-empty">{rows.length?"No accounts match these filters.":"No authorized accounts found."}</p>:
    <div className="staff-table-scroll" tabIndex={0} role="region" aria-label="Staff accounts table">
     <table className="staff-table"><thead><tr><th scope="col">Account</th><th scope="col">Assigned roles</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead><tbody>
      {visible.map(row=><tr key={row.user_id}>
       <td><strong className="staff-name">{row.display_name}{row.user_id===access?.user_id&&<span className="staff-you"> (you)</span>}</strong><span className="staff-email">{row.email}</span>{row.pastoral_test_access&&<span className="staff-test-note">Temporary pastoral test access — fictional records only.</span>}</td>
       <td><RoleTags roles={rolesFor(row)}/><small>Primary: {officeRoles[row.role]}</small></td>
       <td><Status active={row.active}/></td>
       <td><div className="staff-row-actions"><button disabled={busy||!access||row.user_id===access.user_id} onClick={()=>openEditor(row)}>Edit access</button>{row.pastoral_test_access&&<button className="staff-revoke" disabled={busy} onClick={()=>removeTest(row)}>Revoke test access</button>}</div></td>
      </tr>)}
     </tbody></table>
    </div>}
    {!loading&&visible.length>0&&<p className="staff-result-count">Showing {visible.length} of {rows.length} accounts</p>}
   </section>
  </>}
  {section==="roles"&&<section className="church-admin-panel staff-reference">
   <div className="staff-panel-heading"><div><h2>Role permissions</h2><p>Review the access granted by each role. Multiple roles combine permissions.</p></div></div>
   <div className="staff-reference-grid">{(Object.entries(officeRoles) as [OfficeRole,string][]).map(([role,label])=><article className="staff-reference-card" key={role}>
    <h3>{label}</h3><p>{descriptions[role]}</p><details><summary>View permissions</summary><div className="staff-role-tags">{rolePermissions[role].map(permission=><span className="staff-role-tag" key={permission}>{permission.replaceAll("_"," ")}</span>)}</div></details>
   </article>)}</div>
  </section>}
  {section==="history"&&<section className="church-admin-panel">
   <div className="staff-panel-heading"><div><h2>Access history</h2><p>Most recent permission and account status changes.</p></div></div>
   {loading?<p role="status" className="staff-empty">Loading access history…</p>:history.length===0?<p className="staff-empty">No role changes recorded yet.</p>:
   <div className="staff-history-list">{history.map(entry=><article key={entry.id} className="staff-history-item"><div className="staff-history-person"><strong>{rows.find(r=>r.user_id===entry.target_id)?.display_name||"Former account"}</strong><small>{new Date(entry.changed_at).toLocaleString("en-US",{timeZone:"America/New_York"})} · {rows.find(r=>r.user_id===entry.actor_id)?.display_name||"Database administrator"}</small></div><div className="staff-history-change">{entry.previous_role&&<><div><small>Before</small><RoleTags roles={[entry.previous_role,...(entry.previous_additional_roles??[])]}/></div><span className="staff-change-arrow" aria-hidden="true">→</span></>}<div><small>{entry.previous_role?"After":"Authorized"}</small><RoleTags roles={[entry.new_role,...(entry.new_additional_roles??[])]}/><Status active={entry.new_active}/>{entry.previous_pastoral_test_access&&!entry.new_pastoral_test_access&&<small>Pastoral test access revoked</small>}</div></div></article>)}</div>}
  </section>}
 </div>;
}

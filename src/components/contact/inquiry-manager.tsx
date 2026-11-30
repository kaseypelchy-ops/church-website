"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChurchInquiry, InquiryStatus, inquirySearch, statusLabels } from "@/lib/inquiries";
type Filter = InquiryStatus | "all";
async function json(url: string, init?: RequestInit) {
 const res = await fetch(url, { ...init, credentials: "same-origin", cache: "no-store" });
 const data = await res.json().catch(()=>({}));
 if (!res.ok) throw new Error(data.error || "Unable to complete request.");
 return data;
}
export function InquiryManager() {
 const [signedIn,setSignedIn]=useState(false);
 const [ready,setReady]=useState(false);
 const [login,setLogin]=useState({email:"",password:""});
 const [rows,setRows]=useState<ChurchInquiry[]>([]);
 const [filter,setFilter]=useState<Filter>("new");
 const [search,setSearch]=useState("");
 const [selected,setSelected]=useState<string|null>(null);
 const [edit,setEdit]=useState({status:"new" as InquiryStatus, staff_notes:""});
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const refresh = useCallback(async () => {
  const data = await json("/api/admin/inquiries") as ChurchInquiry[];
  setRows(data); setSignedIn(true);
  return data;
 },[]);
 useEffect(()=>{
  let active=true;
  json("/api/admin/inquiries").then((data:ChurchInquiry[])=>{if(active){setRows(data);setSignedIn(true);}})
   .catch(()=>{if(active)setSignedIn(false);}).finally(()=>{if(active)setReady(true);});
  return ()=>{active=false;};
 },[]);
 async function signIn(ev:FormEvent<HTMLFormElement>){
  ev.preventDefault();setBusy(true);setError("");
  try {await json("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(login)});
   await refresh();setLogin({email:"",password:""});}
  catch(e){setError(e instanceof Error?e.message:"Sign in failed.");}
  finally{setBusy(false);}
 }
 async function signOut(){
  setBusy(true);
  try{await json("/api/admin/logout",{method:"POST"});}catch{}
  setSignedIn(false);setRows([]);setSelected(null);setBusy(false);
 }
 async function reload(){
  setBusy(true);setError("");setNotice("");
  try {await refresh();}
  catch(e){setError(e instanceof Error?e.message:"Refresh failed.");}
  finally{setBusy(false);}
 }
 async function save(ev:FormEvent<HTMLFormElement>){
  ev.preventDefault();if(!selected)return;
  setBusy(true);setError("");setNotice("");
  try{
   await json("/api/admin/inquiries",{method:"PATCH",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({id:selected,...edit})});
   const updated=await refresh();setNotice("Inquiry updated.");
   const item=updated.find(x=>x.id===selected);
   if(item)setEdit({status:item.status,staff_notes:item.staff_notes});
  }catch(e){setError(e instanceof Error?e.message:"Save failed.");}
  finally{setBusy(false);}
 }
 const visible=inquirySearch(rows,search,filter);
 const current=rows.find(x=>x.id===selected);
 const counts=(status:Filter)=>status==="all"?rows.length:rows.filter(x=>x.status===status).length;
 const date=(value:string)=>new Date(value).toLocaleString("en-US",{dateStyle:"medium",timeStyle:"short",timeZone:"America/New_York"});
 return <div className="church-admin-wrap">
  <div className="church-admin-header"><p className="eyebrow dark">SALT & LIGHT CHURCH</p><h1>Church inquiries</h1>
   <p>Review visitor messages, add private notes, and track follow-up.</p></div>
  {!ready?<p>Checking administrator access…</p>:!signedIn?
   <section className="church-admin-panel"><h2>Administrator sign in</h2>
    <p>Use your approved church event administrator account.</p>
    <form className="church-event-form" onSubmit={signIn}>
     <label>Email<input type="email" required autoComplete="username" value={login.email} onChange={e=>setLogin({...login,email:e.target.value})}/></label>
     <label>Password<input type="password" required autoComplete="current-password" value={login.password} onChange={e=>setLogin({...login,password:e.target.value})}/></label>
     <button type="submit" disabled={busy} className="salt-button salt-button--dark">{busy?"Signing in…":"Sign in"}</button>
    </form></section>:<>
    <div className="church-admin-toolbar"><Link href="/admin">Dashboard</Link><Link href="/admin/events">Manage events</Link><Link href="/admin/volunteers">Volunteers</Link><button type="button" disabled={busy} onClick={reload}>Refresh</button><button type="button" disabled={busy} onClick={signOut}>Sign out</button></div>
    <section className="church-admin-panel">
     <h2>Inbox ({rows.length})</h2>
     <div className="church-admin-toolbar church-registration-filters" role="group" aria-label="Filter inquiries">
      {(["new","in_progress","resolved","all"] as const).map(status=><button key={status} type="button" aria-pressed={filter===status} onClick={()=>setFilter(status)}>{status==="all"?"All":statusLabels[status]} ({counts(status)})</button>)}
     </div>
     <label className="church-inquiry-search">Search inquiries<input type="search" placeholder="Name, email, subject or message" value={search} onChange={e=>setSearch(e.target.value)}/></label>
     <p className="church-form-hint">Showing {visible.length} of {counts(filter)} in this status.</p>
     {visible.length===0?<p className="church-registration-empty">No inquiries match this view.</p>:
      <div className="church-admin-events">{visible.map(item=><article className="church-admin-event" key={item.id}>
       <div className="church-inquiry-preview"><strong>{item.subject}</strong><p>{item.full_name} · {item.email}</p>
        <small>{statusLabels[item.status]} · {date(item.created_at)}</small></div>
       <button type="button" aria-expanded={selected===item.id} onClick={()=>{setSelected(item.id);setEdit({status:item.status,staff_notes:item.staff_notes});setError("");setNotice("");}}>Open inquiry</button>
      </article>)}</div>}
    </section>
    {current&&<section className="church-admin-panel" aria-label="Selected inquiry">
     <div className="church-admin-toolbar"><h2>{current.subject}</h2><button type="button" onClick={()=>setSelected(null)}>Close</button></div>
     <p><strong>From:</strong> {current.full_name} (<a href={"mailto:"+current.email}>{current.email}</a>)</p>
     <p className="church-form-hint">Received {date(current.created_at)}</p>
     <div className="church-inquiry-message">{current.message}</div>
     <form className="church-event-form" onSubmit={save}>
      <label>Follow-up status<select value={edit.status} onChange={e=>setEdit({...edit,status:e.target.value as InquiryStatus})}>
       <option value="new">New</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option>
      </select></label>
      <label>Private staff notes<textarea rows={5} maxLength={5000} value={edit.staff_notes} onChange={e=>setEdit({...edit,staff_notes:e.target.value})}/></label>
      <p className="church-form-hint">These notes are visible only to authorized church administrators. Saving does not send an email.</p>
      <button className="salt-button salt-button--dark" type="submit" disabled={busy}>{busy?"Saving…":"Save inquiry"}</button>
     </form>
    </section>}
   </>}
   {error&&<p className="church-admin-error" role="alert">{error}</p>}
   {notice&&<p className="church-admin-notice" role="status">{notice}</p>}
 </div>;
}

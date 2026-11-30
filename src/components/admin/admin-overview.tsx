"use client";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { eventDate } from "@/lib/church-events";
type Overview = { upcomingEvents:number; activeRegistrations:number; newInquiries:number; openVolunteers:number; upcoming:{id:string;title:string;starts_at:string;location:string}[] };
async function request(url:string,init?:RequestInit) {
 const response=await fetch(url,{...init,credentials:"same-origin",cache:"no-store"});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw Object.assign(new Error(result.error||"Unable to load dashboard."),{status:response.status});
 return result;
}
export function AdminOverview(){
 const [ready,setReady]=useState(false),[signedIn,setSignedIn]=useState(false);
 const [data,setData]=useState<Overview|null>(null);
 const [login,setLogin]=useState({email:"",password:""});
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const refresh=useCallback(async()=>{const result=await request("/api/admin/overview") as Overview;setData(result);setSignedIn(true);},[]);
 useEffect(()=>{let active=true;request("/api/admin/overview").then((value:Overview)=>{if(active){setData(value);setSignedIn(true);}})
 .catch(()=>{if(active)setSignedIn(false);}).finally(()=>{if(active)setReady(true);});return()=>{active=false;};},[]);
 async function signIn(event:FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setError("");
 try{await request("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(login)});
 await refresh();setLogin({email:"",password:""});}catch(reason){setError(reason instanceof Error?reason.message:"Sign-in failed.");}finally{setBusy(false);}}
 async function reload(){setBusy(true);setError("");
 try{await refresh();}catch(reason){setError(reason instanceof Error?reason.message:"Refresh failed.");if((reason as {status?:number}).status===401){setSignedIn(false);setData(null);}}finally{setBusy(false);}}
 async function signOut(){setBusy(true);try{await request("/api/admin/logout",{method:"POST"});}catch{}setData(null);setSignedIn(false);setBusy(false);}
 const cards=[
 {name:"Upcoming events",value:data?.upcomingEvents,href:"/admin/events",action:"Manage events",detail:"Published future events"},
 {name:"Active registrations",value:data?.activeRegistrations,href:"/admin/events",action:"View attendees",detail:"Across all events"},
 {name:"New inquiries",value:data?.newInquiries,href:"/admin/inquiries",action:"Review messages",detail:"Awaiting staff review"},
 {name:"Volunteer follow-ups",value:data?.openVolunteers,href:"/admin/volunteers",action:"Manage volunteers",detail:"New or contacted"}
 ];
 return <div className="church-admin-wrap">
  <div className="church-admin-header"><p className="eyebrow dark">SALT & LIGHT CHURCH</p><h1>Church administration</h1>
  <p>One place to check events, registrations, messages, and volunteer interests.</p></div>
  {!ready?<p role="status">Checking administrator access…</p>:!signedIn?
  <section className="church-admin-panel"><h2>Administrator sign in</h2><p>Use an approved church administrator account.</p>
  <form className="church-event-form" onSubmit={signIn}>
  <label>Email<input type="email" required autoComplete="username" value={login.email} onChange={e=>setLogin({...login,email:e.target.value})}/></label>
  <label>Password<input type="password" required autoComplete="current-password" value={login.password} onChange={e=>setLogin({...login,password:e.target.value})}/></label>
  <button type="submit" className="salt-button salt-button--dark" disabled={busy}>{busy?"Signing in…":"Sign in"}</button></form></section>:<>
  <div className="church-admin-toolbar"><button type="button" onClick={reload} disabled={busy}>{busy?"Refreshing…":"Refresh overview"}</button>
  <Link href="/" target="_blank" rel="noopener noreferrer">View public website</Link><button type="button" disabled={busy} onClick={signOut}>Sign out</button></div>
  <section className="church-admin-dashboard-grid" aria-label="Administration summary">
  {cards.map(card=><article key={card.name} className="church-admin-panel church-admin-summary-card">
   <p className="eyebrow dark">{card.name}</p><strong className="church-admin-summary-number">{card.value??"—"}</strong>
   <p>{card.detail}</p><Link href={card.href}>{card.action} →</Link>
  </article>)}</section>
  <section className="church-admin-panel"><div className="church-admin-toolbar"><h2>Next five events</h2><Link href="/admin/events">All events →</Link></div>
  {!data?.upcoming.length?<p>No published upcoming events.</p>:<div className="church-admin-events">
   {data.upcoming.map(event=><article key={event.id} className="church-admin-event"><div><strong>{event.title}</strong>
   <p>{eventDate(event.starts_at)}</p><small>{event.location||"Location not specified"}</small></div>
   <Link href="/admin/events">Manage →</Link></article>)}</div>}</section>
  <section className="church-admin-panel"><h2>Management areas</h2>
   <div className="church-admin-toolbar"><Link href="/admin/bulletins">Sunday Bulletin Studio</Link><Link href="/admin/events">Events & registrations</Link><Link href="/admin/inquiries">Contact inquiries</Link><Link href="/admin/volunteers">Volunteer interests</Link></div>
   <p className="church-form-hint">Counts refresh when you select Refresh overview. An active registration is one that has not been cancelled. Staff notes remain private in their respective management areas.</p>
  </section>
  </>}
  {error&&<p role="alert" className="church-admin-error">{error}</p>}
 </div>;
}

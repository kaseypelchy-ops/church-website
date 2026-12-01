"use client";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { eventDate } from "@/lib/church-events";
import type { Bulletin } from "@/lib/bulletins";
import { longDate } from "@/lib/bulletins";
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
 const [bulletins,setBulletins]=useState<Bulletin[]>([]);
 const [today,setToday]=useState("");
 const [bulletinError,setBulletinError]=useState(false);
 const [login,setLogin]=useState({email:"",password:""});
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const refresh=useCallback(async()=>{
  const result=await request("/api/admin/overview") as Overview;
  setData(result);setSignedIn(true);setToday(new Date().toLocaleDateString("en-CA",{timeZone:"America/New_York"}));
  try{const list=await request("/api/admin/bulletins") as Bulletin[];setBulletins(list);setBulletinError(false);}
  catch{setBulletinError(true);}
 },[]);
 useEffect(()=>{
  let active=true;
  Promise.allSettled([request("/api/admin/overview"),request("/api/admin/bulletins")]).then(results=>{
   if(!active)return;
   setToday(new Date().toLocaleDateString("en-CA",{timeZone:"America/New_York"}));
   if(results[0].status==="fulfilled"){setData(results[0].value as Overview);setSignedIn(true);}
   else setSignedIn(false);
   if(results[1].status==="fulfilled"){setBulletins(results[1].value as Bulletin[]);setBulletinError(false);}
   else setBulletinError(true);
  }).finally(()=>{if(active)setReady(true);});
  return()=>{active=false;};
 },[]);
 async function signIn(event:FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setError("");
 try{await request("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(login)});
 await refresh();setLogin({email:"",password:""});}catch(reason){setError(reason instanceof Error?reason.message:"Sign-in failed.");}finally{setBusy(false);}}
 async function reload(){setBusy(true);setError("");
 try{await refresh();}catch(reason){setError(reason instanceof Error?reason.message:"Refresh failed.");if((reason as {status?:number}).status===401){setSignedIn(false);setData(null);}}finally{setBusy(false);}}
 async function signOut(){setBusy(true);try{await request("/api/admin/logout",{method:"POST"});}catch{}setData(null);setBulletins([]);setSignedIn(false);setBusy(false);}
 const sortedBulletins=[...bulletins].sort((a,b)=>b.sunday_date.localeCompare(a.sunday_date)||b.updated_at.localeCompare(a.updated_at));
 const finalBulletins=sortedBulletins.filter(b=>b.status==="published");
 const drafts=sortedBulletins.filter(b=>b.status==="draft");
 const pastBulletins=sortedBulletins.filter(b=>today&&b.sunday_date<today);
 const recent=sortedBulletins.slice(0,5);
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
  <section className="church-admin-panel church-admin-bulletin-panel" aria-label="Sunday bulletins">
   <div className="church-admin-bulletin-heading"><div><p className="eyebrow dark">WEEKLY CHURCH OFFICE</p><h2>Sunday Bulletins</h2><p>Create this Sunday&apos;s bulletin or revisit previous editions.</p></div>
    <Link className="salt-button salt-button--dark" href="/admin/bulletins?new=1">Create bulletin</Link></div>
   <div className="church-admin-bulletin-metrics">
    <div><strong>{bulletins.length}</strong><span>Saved editions</span></div>
    <div><strong>{finalBulletins.length}</strong><span>Final / approved</span></div>
    <div><strong>{drafts.length}</strong><span>Drafts</span></div>
    <div><strong>{pastBulletins.length}</strong><span>Past Sundays</span></div>
   </div>
   <div className="church-admin-toolbar"><h3>Recent bulletins</h3><Link href="/admin/bulletins?view=history">View complete history →</Link></div>
   {bulletinError?<p role="status">Bulletin history could not be loaded. Open Bulletin Studio to try again.</p>:
    recent.length===0?<p>No bulletins saved yet. Create the first Sunday bulletin to begin your archive.</p>:
    <div className="church-admin-bulletin-list">{recent.map(b=><article className="church-admin-bulletin-row" key={b.id}>
      <div><strong>{b.title}</strong><p>{longDate(b.sunday_date)}</p>
       <span className={"church-admin-bulletin-status "+(b.status==="published"?"is-final":"")}>{b.status==="published"?"Final / approved":"Draft"}</span></div>
      <Link href={"/admin/bulletins?bulletin="+encodeURIComponent(b.id)}>Open bulletin →</Link>
    </article>)}</div>}
   <p className="church-form-hint">Bulletins are saved by Sunday date. Existing editions remain available until an administrator deletes them.</p>
  </section>
  <section className="church-admin-panel"><div className="church-admin-toolbar"><h2>Next five events</h2><Link href="/admin/events">All events →</Link></div>
  {!data?.upcoming.length?<p>No published upcoming events.</p>:<div className="church-admin-events">
   {data.upcoming.map(event=><article key={event.id} className="church-admin-event"><div><strong>{event.title}</strong>
   <p>{eventDate(event.starts_at)}</p><small>{event.location||"Location not specified"}</small></div>
   <Link href="/admin/events">Manage →</Link></article>)}</div>}</section>
  <section className="church-admin-panel"><h2>Management areas</h2>
   <div className="church-admin-toolbar"><Link href="/admin/people">Members &amp; Households</Link><Link href="/admin/ministries">Ministries &amp; Scheduling</Link><Link href="/admin/giving">Giving &amp; Donations</Link><Link href="/admin/media">Media Library</Link><Link href="/admin/announcements">Announcements Center</Link><Link href="/admin/bulletins">Sunday Bulletin Studio</Link><Link href="/admin/events">Events & registrations</Link><Link href="/admin/inquiries">Contact inquiries</Link><Link href="/admin/volunteers">Volunteer interests</Link></div>
   <p className="church-form-hint">Counts refresh when you select Refresh overview. An active registration is one that has not been cancelled. Staff notes remain private in their respective management areas.</p>
  </section>
  </>}
  {error&&<p role="alert" className="church-admin-error">{error}</p>}
 </div>;
}

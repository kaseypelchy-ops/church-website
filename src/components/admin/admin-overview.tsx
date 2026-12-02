"use client";
import Link from "next/link";
import {FormEvent,useCallback,useEffect,useMemo,useState} from "react";
import {eventDate} from "@/lib/church-events";
import type {Bulletin} from "@/lib/bulletins";
import {longDate} from "@/lib/bulletins";
import {workspaces} from "@/lib/church-office-workspaces";
import {officeDestinations,officeVisible} from "@/lib/church-office-navigation";
import {useChurchWorkspace,WorkspacePicker} from "@/components/admin/workspace-picker";

type Overview={upcomingEvents:number;activeRegistrations:number;newInquiries:number;openVolunteers:number;upcoming:{id:string;title:string;starts_at:string;location:string}[]};
type Tool={name:string;description:string;href:string;label:string;icon:string;keywords:string};
type Group={id:string;title:string;intro:string;tools:Tool[]};
const groups:Group[]=[
 {id:"people",title:"People & households",intro:"Keep the church directory and family relationships organized.",tools:[
  {name:"People & Families",description:"Manage adult records, contact details, households and individual profiles.",href:"/admin/people",label:"Open directory",icon:"PE",keywords:"people person members families families household contact directory"},
  {name:"Import People",description:"Upload a spreadsheet of people, families and ministry team assignments.",href:"/admin/people/import",label:"Import CSV",icon:"IM",keywords:"csv import bulk spreadsheet directory people families members teams"},
  {name:"Volunteer Teams",description:"Assign volunteers to teams, manage shifts and link inquiry records.",href:"/admin/ministries",label:"Manage ministries",icon:"MS",keywords:"volunteers schedule ministry team shifts link"},
  {name:"Hospitality Supplies",description:"Track coffee, cups, paper products, and items that need purchasing.",href:"/admin/hospitality-inventory",label:"Open supplies",icon:"HS",keywords:"hospitality coffee paper cups cleaning stock inventory shopping"},
  {name:"Volunteer Calendar",description:"Plan monthly volunteer schedules and print a PDF calendar with names.",href:"/admin/volunteer-planner",label:"Plan volunteers",icon:"VP",keywords:"volunteers schedule month planner calendar pdf print"}]},
 {id:"events",title:"Events & hospitality",intro:"Keep upcoming gatherings and registrations up to date.",tools:[
  {name:"Events & Signups",description:"Manage event details, attendee registrations and check-in.",href:"/admin/events",label:"Manage events",icon:"EV",keywords:"events calendar attendee registration check in"}]},
 {id:"communications",title:"Communications & Sunday services",intro:"Prepare weekly materials and follow up with visitors.",tools:[
  {name:"Messages",description:"Review incoming questions and messages from the website.",href:"/admin/inquiries",label:"Review messages",icon:"IN",keywords:"contact inquiries messages visitors"},
  {name:"Volunteer Requests",description:"Review volunteer applications, notes and follow-up status.",href:"/admin/volunteers",label:"Review volunteer requests",icon:"VO",keywords:"volunteer interest inquiries applications"},
  {name:"Sunday Service",description:"Prepare the service bulletin, inserts and Sunday print packet in one guided workflow.",href:"/admin/sunday",label:"Prepare Sunday",icon:"SU",keywords:"sunday service worship publishing print preparation"},
  {name:"Announcements",description:"Manage church announcements and dates.",href:"/admin/announcements",label:"Manage announcements",icon:"AN",keywords:"announcements communication news"},
  {name:"Media Library",description:"Keep approved church images and media organized.",href:"/admin/media",label:"Open media library",icon:"ME",keywords:"media library uploads images photos"}]}
];
async function request(url:string,init?:RequestInit){
 const response=await fetch(url,{...init,credentials:"same-origin",cache:"no-store"});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw Object.assign(new Error(data.error||"Unable to load Church Office."),{status:response.status});
 return data;
}
export function AdminOverview(){
 const [ready,setReady]=useState(false),[signedIn,setSignedIn]=useState(false);
 const [data,setData]=useState<Overview|null>(null),[bulletins,setBulletins]=useState<Bulletin[]>([]);
 const [bulletinError,setBulletinError]=useState(false),[today,setToday]=useState("");
 const [login,setLogin]=useState({email:"",password:""});
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const [toolSearch,setToolSearch]=useState("");
 const workspacePreference=useChurchWorkspace(signedIn);
 const activeWorkspace=workspaces[workspacePreference.workspace];
 const refresh=useCallback(async()=>{
  const result=await request("/api/admin/overview") as Overview;
  setData(result);setSignedIn(true);
  setToday(new Date().toLocaleDateString("en-CA",{timeZone:"America/New_York"}));
  try{setBulletins(await request("/api/admin/bulletins") as Bulletin[]);setBulletinError(false);}
  catch{setBulletinError(true);}
 },[]);
 useEffect(()=>{let active=true;
  Promise.allSettled([request("/api/admin/overview"),request("/api/admin/bulletins")]).then(results=>{
   if(!active)return;
   setToday(new Date().toLocaleDateString("en-CA",{timeZone:"America/New_York"}));
   if(results[0].status==="fulfilled"){setData(results[0].value as Overview);setSignedIn(true);}
   else{setSignedIn(false);setError(results[0].reason?.status===401?"":"Dashboard data is currently unavailable. Sign in again or refresh to retry.");}
   if(results[1].status==="fulfilled"){setBulletins(results[1].value as Bulletin[]);setBulletinError(false);}
   else setBulletinError(true);
  }).finally(()=>{if(active)setReady(true)});
  return()=>{active=false};
 },[]);
 async function signIn(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setError("");
  try{await request("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(login)});
   await refresh();setLogin({email:"",password:""});}
  catch(reason){setError(reason instanceof Error?reason.message:"Sign in failed.");}
  finally{setBusy(false)}
 }
 async function reload(){
  setBusy(true);setError("");
  try{await refresh();}
  catch(reason){setError(reason instanceof Error?reason.message:"Unable to refresh.");if((reason as {status?:number}).status===401){setSignedIn(false);setData(null);}}
  finally{setBusy(false)}
 }
 async function signOut(){
  setBusy(true);try{await request("/api/admin/logout",{method:"POST"});}catch{}
  setData(null);setBulletins([]);setSignedIn(false);setBusy(false);setError("");
 }
 const recentBulletins=useMemo(()=>[...bulletins].sort((a,b)=>b.sunday_date.localeCompare(a.sunday_date)||b.updated_at.localeCompare(a.updated_at)),[bulletins]);
 const drafts=recentBulletins.filter(b=>b.status==="draft");
 const published=recentBulletins.filter(b=>b.status==="published");
 const pastCount=recentBulletins.filter(b=>today&&b.sunday_date<today).length;
 const search=toolSearch.trim().toLowerCase();
 const allowedPages=activeWorkspace.navigation as readonly string[];
 const visibleGroups=groups.map(group=>({...group,tools:group.tools.filter(tool=>officeVisible(officeDestinations.find(d=>d.href===tool.href)??{name:tool.name,href:tool.href,category:"",description:"",keywords:""},allowedPages)&&(!search||[tool.name,tool.description,tool.keywords].join(" ").toLowerCase().includes(search)))})).filter(group=>group.tools.length);
 const pendingInquiries=data?.newInquiries??0,pendingVolunteers=data?.openVolunteers??0;
 const tasks=[
  {name:"New contact inquiries",count:pendingInquiries,href:"/admin/inquiries",action:"Review messages",detail:"Messages awaiting review"},
  {name:"Volunteer follow-ups",count:pendingVolunteers,href:"/admin/volunteers",action:"Review interests",detail:"New or contacted inquiries"},
  {name:"Bulletins in draft",count:drafts.length,href:"/admin/sunday",action:"Prepare Sunday",detail:"Saved drafts awaiting finalization"}
 ];
 const allQuickActions=[
  {label:"Add or find a person",href:"/admin/people",hint:"Directory"},
  {label:"Prepare Sunday",href:"/admin/sunday",hint:"Sunday service"},
  {label:"Manage an event",href:"/admin/events",hint:"Calendar"},
  {label:"Schedule volunteers",href:"/admin/ministries",hint:"Ministry"},
  {label:"Hospitality supplies",href:"/admin/hospitality-inventory",hint:"Supplies"},
  {label:"Volunteer calendar",href:"/admin/volunteer-planner",hint:"Scheduling"},
  {label:"Review messages",href:"/admin/inquiries",hint:"Visitors"},
  {label:"Review volunteer requests",href:"/admin/volunteers",hint:"Volunteers"},
  {label:"Manage announcements",href:"/admin/announcements",hint:"Communications"},
  {label:"Open media library",href:"/admin/media",hint:"Worship"}
 ];
 const quickActions=allQuickActions.filter(action=>(activeWorkspace.actions as readonly string[]).includes(action.href));
 const focusedTasks=tasks.filter(task=>(activeWorkspace.tasks as readonly string[]).includes(task.href==="/admin/inquiries"?"inquiries":task.href==="/admin/volunteers"?"volunteers":"bulletins"));
 const visibleMetrics=[
  {label:"Upcoming events",number:data?.upcomingEvents,detail:"Published events",href:"/admin/events"},
  {label:"Active registrations",number:data?.activeRegistrations,detail:"Not cancelled",href:"/admin/events"},
  {label:"New inquiries",number:data?.newInquiries,detail:"Awaiting review",href:"/admin/inquiries"},
  {label:"Volunteer follow-ups",number:data?.openVolunteers,detail:"Need a response",href:"/admin/volunteers"}
 ].filter(metric=>(activeWorkspace.navigation as readonly string[]).includes(metric.href));
 return <div className="church-admin-wrap church-office">
  {!ready?<section className="church-admin-panel"><p role="status">Checking Church Office access…</p></section>:!signedIn?
  <div className="church-office-signin">
   <div className="church-office-signin-intro"><p className="church-office-kicker">SALT &amp; LIGHT CHURCH</p><h1>Church Office</h1>
    <p>A private place for your team to manage people, events, volunteers, communications and Sunday services.</p></div>
   <section className="church-admin-panel"><h2>Staff sign in</h2><p>Use your approved church administrator account.</p>
    <form className="church-event-form" onSubmit={signIn}>
     <label>Email<input type="email" autoComplete="username" required value={login.email} onChange={e=>setLogin({...login,email:e.target.value})}/></label>
     <label>Password<input type="password" autoComplete="current-password" required value={login.password} onChange={e=>setLogin({...login,password:e.target.value})}/></label>
     <button className="salt-button salt-button--dark" type="submit" disabled={busy}>{busy?"Signing in…":"Sign in to Church Office"}</button>
    </form>
   </section>
   {error&&<p role="alert" className="church-admin-error">{error}</p>}
  </div>:
  <div className="church-office-layout">
   <aside className="church-office-sidebar" aria-label="Church Office navigation">
    <div className="church-office-sidebar-heading"><span className="church-office-sidebar-mark" aria-hidden="true">S<span>&amp;</span>L</span>
     <div><strong>Church Office</strong><small>Staff workspace</small></div>
    </div>
    <nav aria-label="All your tools">
     <a href="#office-overview">Home</a>
     <Link href="/admin/help">Help & How-To</Link>
     {focusedTasks.length>0&&<a href="#office-attention">Needs attention</a>}
     {visibleGroups.map(group=><a href={"#office-"+group.id} key={group.id}>{group.title}</a>)}
     {(activeWorkspace.navigation as readonly string[]).includes("/admin/sunday")&&<a href="#office-bulletins">Sunday bulletins</a>}
     {workspacePreference.workspace==="all"&&<a href="#office-giving">Giving — on hold</a>}
    </nav>
    <div className="church-office-sidebar-note"><strong>Website editing is restricted</strong><p>This workspace manages church operations, not the public website design or content.</p></div>
   </aside>
   <div className="church-office-main">
    <header className="church-office-topbar" id="office-overview">
     <div><p className="church-office-kicker">SALT &amp; LIGHT · PRIVATE STAFF DASHBOARD</p><h1>{workspacePreference.workspace==="all"?"Church Office":activeWorkspace.label}</h1>
      <p>{activeWorkspace.intro}</p></div>
     <div className="church-office-top-actions">
      <button type="button" disabled={busy} onClick={reload}>{busy?"Refreshing…":"Refresh data"}</button>
      <Link href="/" target="_blank" rel="noopener noreferrer">View website ↗</Link>
      <button type="button" disabled={busy} onClick={signOut}>Sign out</button>
     </div>
    </header>
    {error&&<p role="alert" className="church-admin-error">{error}</p>}
    <section className="church-office-workspace-intro" aria-label="Your Church Office workspace"><div><p className="church-office-kicker">YOUR HOME SCREEN</p><h2>Your ministry workspace</h2><p>Choose the tools most relevant to your responsibilities. Your view is saved to your account. This is a display preference, not an access permission.</p></div><div><WorkspacePicker workspace={workspacePreference.workspace} onChange={workspacePreference.choose} saving={workspacePreference.saving}/>{workspacePreference.loading&&<small>Loading your saved view…</small>}{workspacePreference.error&&<small role="alert">{workspacePreference.error}</small>}</div></section>
    {visibleMetrics.length>0&&<section aria-label="Church activity at a glance" className="church-office-metrics">
     {visibleMetrics.map(metric=><Link className="church-office-metric" href={metric.href} key={metric.label}>
      <span>{metric.label}</span><strong>{metric.number??"—"}</strong><small>{metric.detail}</small>
     </Link>)}
    </section>}
    {focusedTasks.length>0&&<section className="church-office-section" id="office-attention">
     <div className="church-office-section-heading"><div><p className="church-office-kicker">DAILY WORK</p><h2>Needs attention</h2><p>Start with these items when you open Church Office.</p></div></div>
     <div className="church-office-attention-grid">
      {focusedTasks.map(task=><article key={task.name} className="church-office-attention-card">
       <div><span className="church-office-task-number">{task.count}</span><div><h3>{task.name}</h3><p>{task.detail}</p></div></div>
       <Link href={task.href}>{task.action} <span aria-hidden="true">→</span></Link>
      </article>)}
     </div>
    </section>}
    <section className="church-office-section">
     <div className="church-office-section-heading"><div><p className="church-office-kicker">SHORTCUTS</p><h2>Quick actions</h2></div></div>
     <div className="church-office-quick-grid">
      {quickActions.map(action=><Link href={action.href} key={action.label} className="church-office-quick-action">
       <span>{action.hint}</span><strong>{action.label}</strong><span className="church-office-quick-arrow" aria-hidden="true">↗</span>
      </Link>)}
     </div>
    </section>
    <section className="church-office-section church-office-tools" id="office-tools">
     <div className="church-office-section-heading"><div><p className="church-office-kicker">WORKSPACE</p><h2>All your tools</h2><p>Choose the area that matches what you need to do.</p></div>
      <label className="church-office-search"><span>Find a page</span><input type="search" value={toolSearch} onChange={e=>setToolSearch(e.target.value)} placeholder="Search people, volunteers, bulletins…" aria-label="Search management tools"/></label>
     </div>
     {visibleGroups.length===0?<p role="status" className="church-office-no-results">No matching tools. Try a different search.</p>:
      visibleGroups.map(group=><div className="church-office-group" id={"office-"+group.id} key={group.id}>
       <div className="church-office-group-heading"><h3>{group.title}</h3><p>{group.intro}</p></div>
       <div className="church-office-tool-grid">{group.tools.map(tool=><Link key={tool.href} href={tool.href} className="church-office-tool-card">
        <span className="church-office-tool-initials" aria-hidden="true">{tool.icon}</span>
        <strong>{tool.name}</strong><span className="church-office-tool-description">{tool.description}</span>
        <span className="church-office-tool-link">{tool.label} <span aria-hidden="true">→</span></span>
       </Link>)}</div>
      </div>)
     }
    </section>
    {((activeWorkspace.navigation as readonly string[]).includes("/admin/sunday")||(activeWorkspace.navigation as readonly string[]).includes("/admin/events"))&&<div className="church-office-lower-grid">
     {(activeWorkspace.navigation as readonly string[]).includes("/admin/sunday")&&<section className="church-office-section" id="office-bulletins">
      <div className="church-office-section-heading"><div><p className="church-office-kicker">SUNDAY PREPARATION</p><h2>Bulletin desk</h2></div>
       <Link href="/admin/sunday" className="church-office-small-button">Sunday Publishing</Link></div>
      <div className="church-office-bulletin-stats">
       <div><strong>{recentBulletins.length}</strong><span>Saved</span></div>
       <div><strong>{drafts.length}</strong><span>Drafts</span></div>
       <div><strong>{published.length}</strong><span>Final</span></div>
       <div><strong>{pastCount}</strong><span>Past Sundays</span></div>
      </div>
      {bulletinError?<p role="status">Bulletin history is unavailable. You can still open Bulletin Studio.</p>:recentBulletins.length===0?<p>No bulletins saved yet.</p>:
       <div className="church-office-mini-list">{recentBulletins.slice(0,3).map(b=><Link href={"/admin/bulletins?bulletin="+encodeURIComponent(b.id)} key={b.id}>
        <span><strong>{b.title}</strong><small>{longDate(b.sunday_date)}</small></span><span className="church-office-mini-tag">{b.status==="published"?"Final":"Draft"}</span>
       </Link>)}</div>}
      <Link href="/admin/sunday" className="church-office-text-link">Open Sunday Service →</Link>
     </section>}
     {(activeWorkspace.navigation as readonly string[]).includes("/admin/events")&&<section className="church-office-section">
      <div className="church-office-section-heading"><div><p className="church-office-kicker">COMING UP</p><h2>Next events</h2></div><Link href="/admin/events" className="church-office-text-link">All events →</Link></div>
      {!data?.upcoming.length?<p>No published upcoming events.</p>:
       <div className="church-office-mini-list">{data.upcoming.map(event=><Link key={event.id} href="/admin/events">
        <span><strong>{event.title}</strong><small>{eventDate(event.starts_at)}{event.location?" · "+event.location:""}</small></span><span aria-hidden="true">→</span>
       </Link>)}</div>}
     </section>}
    </div>}
    <section className="church-office-help-banner"><div><h2>Need help finding something?</h2><p>Use the step-by-step guides for everyday church tasks.</p></div><Link href="/admin/help">Open Church Office Help →</Link></section>
    {workspacePreference.workspace==="all"&&<section className="church-office-giving" id="office-giving" aria-label="Giving module status">
     <div><p className="church-office-kicker">FUTURE MODULE</p><h2>Giving &amp; Donations</h2><p>On hold until the church provides authorized Tithely access. Financial data and permissions remain separate from general staff tools.</p></div>
     <span className="church-office-hold-label">On hold</span>
    </section>}
   </div>
  </div>}
 </div>;
}

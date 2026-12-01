"use client";
import Link from "next/link";
import {useCallback,useEffect,useMemo,useState} from "react";
import type {Bulletin} from "@/lib/bulletins";
import type {SundayService} from "@/lib/sunday-services";
import {longDate,nextSunday,panelBlocks,bulletinPanels} from "@/lib/bulletins";
import "./page.css";

type LoadState="loading"|"ready"|"signin"|"error";
async function loadBulletins():Promise<Bulletin[]>{
 const response=await fetch("/api/admin/bulletins",{credentials:"same-origin",cache:"no-store"});
 if(response.status===401)throw Object.assign(new Error("Sign in to Church Office to prepare Sunday."),{status:401});
 if(!response.ok)throw new Error("Bulletin data is unavailable. Try refreshing the page.");
 return response.json() as Promise<Bulletin[]>;
}
export default function SundayPublishingCenter(){
 const [status,setStatus]=useState<LoadState>("loading");
 const [error,setError]=useState("");
 const [bulletins,setBulletins]=useState<Bulletin[]>([]);
 const [services,setServices]=useState<SundayService[]>([]);
 const [serviceError,setServiceError]=useState(false);
 const [selectedDate,setSelectedDate]=useState("");
 const refresh=useCallback(async()=>{
  setStatus("loading");setError("");
  try{const data=await loadBulletins();setBulletins(data);
   try{const res=await fetch("/api/admin/sunday-services",{credentials:"same-origin",cache:"no-store"});if(!res.ok)throw new Error("Service details unavailable");setServices(await res.json() as SundayService[]);setServiceError(false);}catch{setServiceError(true);}
   setStatus("ready");}
  catch(reason){const failure=reason as Error&{status?:number};setError(failure.message);setStatus(failure.status===401?"signin":"error");}
 },[]);
 useEffect(()=>{void Promise.resolve().then(()=>{const requested=new URLSearchParams(window.location.search).get("date");if(requested&&/^\\d{4}-\\d{2}-\\d{2}$/.test(requested))setSelectedDate(requested);void refresh();});},[refresh]);
 const dates=useMemo(()=>[...new Set([nextSunday(),...bulletins.map(item=>item.sunday_date),...services.map(item=>item.sunday_date)])].sort((a,b)=>b.localeCompare(a)),[bulletins,services]);
 const date=selectedDate&&dates.includes(selectedDate)?selectedDate:dates.includes(nextSunday())?nextSunday():dates[0];
 const service=services.find(item=>item.sunday_date===date);
 const serviceLink="/admin/sunday/service?date="+encodeURIComponent(date);
 const edition=useMemo(()=>bulletins.filter(item=>item.sunday_date===date).sort((a,b)=>b.updated_at.localeCompare(a.updated_at))[0], [bulletins,date]);
 const editionLink=edition?"/admin/bulletins?bulletin="+encodeURIComponent(edition.id):"/admin/bulletins?new=1&date="+encodeURIComponent(date);
 const insertsLink=edition?editionLink+"&tab=inserts":editionLink;
 const filledPanels=edition?bulletinPanels.filter(panel=>panelBlocks(edition.blocks,panel).length>0).length:0;
 const steps=[
  {number:"01",title:"Sunday bulletin",description:edition?"Open the saved edition to review its four panels, cover and service information.":"Start a Sunday bulletin and save it before adding inserts.",href:editionLink,action:edition?"Edit bulletin":"Create bulletin",state:edition?(edition.status==="published"?"Published":"Draft"):"Not started"},
  {number:"02",title:"Announcement inserts",description:"Create and print optional announcement slicks in the bulletin's Inserts workspace.",href:insertsLink,action:edition?"Design inserts":"Save a bulletin first",state:edition?"Available in studio":"Requires bulletin"},
  {number:"03",title:"Announcements & events",description:"Review church announcements and upcoming events before you finalize the copy.",href:"/admin/announcements",action:"Review announcements",state:"Manual review"},
  {number:"04",title:"Sermon & service details",description:"Plan the message, scripture, speaker, worship order and service media in one dedicated workspace.",href:serviceLink,action:service?"Edit service details":"Plan service",state:service?service.status==="ready"?"Ready":"Draft":serviceError?"Unavailable":"Not started"},
  {number:"05",title:"Print & publish",description:"Check the actual-size preview and print fit, then publish the bulletin in the studio when approved.",href:editionLink,action:edition?"Review and print":"Create a bulletin first",state:edition?.status==="published"?"Bulletin published":"Pending review"}
 ];
 return <main className="church-admin-page sunday-center">
  <div className="sunday-center-header">
   <div><p className="sunday-center-eyebrow">CHURCH OFFICE / SUNDAY SERVICES</p><h1>Sunday Publishing Center</h1><p>One place to prepare Sunday services. Open the editor only when you need to change the bulletin or its inserts.</p></div>
   <Link href={editionLink} className="sunday-center-primary">{edition?"Open bulletin editor":"Create bulletin"}</Link>
  </div>
  {status==="loading"?<section className="sunday-center-panel" role="status">Loading Sunday editions…</section>:
   status!=="ready"?<section className="sunday-center-panel"><h2>{status==="signin"?"Staff sign-in required":"Unable to load editions"}</h2><p role="alert">{error}</p><div className="sunday-center-actions"><Link href="/admin" className="sunday-center-primary">Go to Church Office</Link><button type="button" onClick={()=>void refresh()}>Try again</button></div></section>:
   <>
    <section className="sunday-center-panel sunday-center-select" aria-label="Choose Sunday">
     <div><label htmlFor="sunday-edition-date">Preparing for Sunday</label><select id="sunday-edition-date" value={date} onChange={e=>setSelectedDate(e.target.value)}>{dates.map(day=><option value={day} key={day}>{longDate(day)}</option>)}</select></div>
     <div className="sunday-center-edition"><span className="sunday-center-muted">Selected edition</span><strong>{edition?.title||"No bulletin created yet"}</strong><span>{edition?edition.status==="published"?"Published bulletin":"Draft bulletin":"Create a bulletin to start this Sunday"}</span></div>
     <button type="button" onClick={()=>void refresh()} className="sunday-center-refresh">Refresh data</button>
    </section>
    <section className="sunday-center-summary" aria-label="Sunday preparation summary">
     <div><span>Bulletin status</span><strong>{edition?edition.status==="published"?"Published":"Draft":"Not started"}</strong><small>Status from Bulletin Studio</small></div>
     <div><span>Panels with content</span><strong>{edition?filledPanels+" / 4":"—"}</strong><small>Informational, not an approval check</small></div>
     <div><span>Announcement inserts</span><strong>{edition?"Available":"—"}</strong><small>{edition?"Open inserts directly from the checklist":"Save a bulletin first"}</small></div>
    </section>
    <div className="sunday-center-section-title"><div><p className="sunday-center-eyebrow">SUNDAY WORKFLOW</p><h2>Preparation checklist</h2><p>Follow these steps. Your central checklist. Service readiness comes from saved service details; the bulletin editor remains a separate review and print step.</p></div></div>
    <div className="sunday-center-steps">{steps.map(step=><article className="sunday-center-step" key={step.number}>
     <span className="sunday-center-number">{step.number}</span>
     <div><div className="sunday-center-step-heading"><h3>{step.title}</h3><span className="sunday-center-status">{step.state}</span></div><p>{step.description}</p><Link href={step.href}>{step.action} <span aria-hidden="true">→</span></Link></div>
    </article>)}</div>
    <section className="sunday-center-panel sunday-center-footer"><div><h2>Ready to finish the print packet?</h2><p>Open the selected bulletin to preview the fold, check insert fit and use the browser print/PDF controls. Physical duplex alignment still needs a test print.</p></div><Link className="sunday-center-primary" href={editionLink}>{edition?"Open editor and print preview":"Create Sunday bulletin"}</Link></section>
   </>}
 </main>;
}

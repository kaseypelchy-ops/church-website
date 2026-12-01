"use client";
import Link from "next/link";
import Image from "next/image";
import {MediaPicker} from "@/components/admin/media-picker";
import {BulletinInsertStudio} from "@/components/bulletins/bulletin-inserts";
import type {SundayService} from "@/lib/sunday-services";
import {serviceBulletinText} from "@/lib/sunday-services";
import {FormEvent,useCallback,useEffect,useRef,useState} from "react";
import {Bulletin,BulletinBlock,BulletinKind,BulletinLayout,BulletinStatus,BulletinPanel,bulletinKinds,bulletinPanels,createBlock,initialBlocks,longDate,nextSunday,normalizePanels,panelBlocks} from "@/lib/bulletins";
import type {ChurchEvent} from "@/lib/church-events";
import {Announcement,availableForBulletin,announcementEventDate} from "@/lib/announcements";
type Editor={id:string|null;title:string;sunday_date:string;layout:BulletinLayout;status:BulletinStatus;blocks:BulletinBlock[]};
const makeEditor=():Editor=>({id:null,title:"Sunday Bulletin",sunday_date:nextSunday(),layout:"folded",status:"draft",blocks:initialBlocks()});
const kindLabels:Record<BulletinKind,string>={heading:"Heading",text:"Paragraph",event:"Church event",image:"Image",divider:"Divider",link:"Link",qr:"QR code"};
const panelNames:Record<BulletinPanel,string>={cover:"Front cover","inside-left":"Inside left","inside-right":"Inside right",back:"Back cover"};
async function json(url:string,init?:RequestInit){
 const res=await fetch(url,{...init,credentials:"same-origin",cache:"no-store"});
 const body=await res.json().catch(()=>({}));if(!res.ok)throw Object.assign(new Error(body.error||"Request failed"),{status:res.status});return body;
}
function BulletinQr({url,label,compact=false}:{url:string;label:string;compact?:boolean}){
 if(!url)return null;
 const imageUrl="https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=6&data="+encodeURIComponent(url);
 return <div className={"bulletin-qr"+(compact?" bulletin-qr--compact":"")}>
  <Image unoptimized src={imageUrl} width={compact?82:138} height={compact?82:138} alt={"QR code for "+label}/>
  <span>{label}</span>
 </div>;
}
function PrintedBlock({block}:{block:BulletinBlock}){
 if(block.kind==="divider")return <hr className="bulletin-rule"/>;
 if(block.kind==="qr")return <BulletinQr url={block.url} label={block.title||"Visit the church website"}/>;
 if(block.kind==="image")return block.url?<figure className="bulletin-image"><Image unoptimized src={block.url} width={800} height={440} alt={block.title||"Church bulletin illustration"}/>{block.title&&<figcaption>{block.title}</figcaption>}</figure>:null;
 if(block.kind==="heading")return <h3>{block.title}</h3>;
 if(block.kind==="link")return <p className="bulletin-link"><strong>{block.title||"Learn more"}:</strong> {block.body||"More information online."}{block.url&&<span className="bulletin-short-url"> {block.url.split("/")[2]||block.url}</span>}</p>;
 if(block.kind==="event")return <div className="bulletin-event"><div><strong>{block.title}</strong><p>{block.body}</p></div>{block.url&&<BulletinQr url={block.url} label="Event details" compact/>}</div>;
 return <p className="bulletin-paragraph" style={{whiteSpace:"pre-line"}}>{block.body}</p>;
}
function BulletinPrint({value}:{value:Editor}){
 const cover=<div className="bulletin-cover">
  <div className="bulletin-cover-inner"><div className="bulletin-cover-logo"><Image src="/images/brand/salt-and-light-primary.png" alt="Salt & Light Church official logo" width={330} height={100} priority sizes="(max-width: 800px) 200px, 280px"/></div><div className="bulletin-cover-line"/><h2>{value.title}</h2><p className="bulletin-cover-date">{longDate(value.sunday_date)}</p><div className="bulletin-cover-bottom">WORSHIP · COMMUNITY · SERVICE</div></div>
  {panelBlocks(value.blocks,"cover").length>0&&<div className="bulletin-cover-added">{panelBlocks(value.blocks,"cover").map(b=><PrintedBlock block={b} key={b.id}/>)}</div>}
 </div>;
 const insideLeft=<div className="bulletin-print-content">{panelBlocks(value.blocks,"inside-left").map(b=><PrintedBlock block={b} key={b.id}/>)}</div>;
 const insideRight=<div className="bulletin-print-content">{panelBlocks(value.blocks,"inside-right").map(b=><PrintedBlock block={b} key={b.id}/>)}</div>;
 const back=<div className="bulletin-back">
  <div><div className="bulletin-back-kicker">SALT & LIGHT CHURCH</div><h3>You&apos;re welcome here.</h3><p>Worship together. Grow in faith. Serve our neighbors.</p></div>
  <div className="bulletin-back-details"><p><strong>Sunday Worship</strong><span>10:00 AM</span></p><p><strong>Children&apos;s Church</strong><span>10:00 AM · Kid Zone</span></p><p><strong>Location</strong><span>Port Allegany, Pennsylvania</span></p></div>
  {panelBlocks(value.blocks,"back").map(b=><PrintedBlock block={b} key={b.id}/>)}
  <div className="bulletin-back-connect"><BulletinQr url="https://saltlightchurch.vercel.app" label="Events · Ministries · Contact" compact/><small>saltlightchurch.vercel.app</small></div>
 </div>;
 if(value.layout==="letter")return <div className="bulletin-print bulletin-print--letter"><div data-panel="letter" className="bulletin-page"><div className="bulletin-fit-content">{cover}<div className="bulletin-print-content">{value.blocks.map(b=><PrintedBlock block={b} key={b.id}/>)}</div><div className="bulletin-print-footer">Salt & Light Church · Port Allegany, Pennsylvania · Sunday Worship 10:00 AM</div></div></div></div>;
 return <div className="bulletin-print bulletin-print--folded">
  <div className="bulletin-sheet"><div data-panel="back" className="bulletin-panel bulletin-panel--back"><div className="bulletin-fit-content">{back}</div></div><div data-panel="cover" className="bulletin-panel bulletin-panel--cover"><div className="bulletin-fit-content">{cover}</div></div></div>
  <div className="bulletin-sheet"><div data-panel="inside-left" className="bulletin-panel bulletin-panel--inside-left"><div className="bulletin-fit-content">{insideLeft}</div></div><div data-panel="inside-right" className="bulletin-panel bulletin-panel--inside-right"><div className="bulletin-fit-content">{insideRight}</div></div></div>
 </div>;
}
export function BulletinStudio(){
 const [ready,setReady]=useState(false),[signedIn,setSignedIn]=useState(false),[busy,setBusy]=useState(false);
 const [login,setLogin]=useState({email:"",password:""}),[items,setItems]=useState<Bulletin[]>([]),[events,setEvents]=useState<ChurchEvent[]>([]),[announcements,setAnnouncements]=useState<Announcement[]>([]);
 const [current,setCurrent]=useState<Editor|null>(null),[dirty,setDirty]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [historyQuery,setHistoryQuery]=useState("");
 const [historyStatus,setHistoryStatus]=useState<"all"|"draft"|"published">("all");
 const [historyYear,setHistoryYear]=useState("all");
 const [libraryOpen,setLibraryOpen]=useState(true);
 const [workspaceTab,setWorkspaceTab]=useState<"bulletin"|"inserts">("bulletin");
 const [service,setService]=useState<SundayService|null>(null);
 const [serviceError,setServiceError]=useState("");
 const editorSection=useRef<HTMLElement|null>(null);
 const previewSection=useRef<HTMLElement|null>(null);
 const handledQuery=useRef<string|null>(null);
 const [drag,setDrag]=useState<string|null>(null);
 const [canvasMode,setCanvasMode]=useState(true);
 const [selectedCanvasBlock,setSelectedCanvasBlock]=useState<string|null>(null);
 const [activePanel,setActivePanel]=useState<BulletinPanel>("inside-left");
 const [overflows,setOverflows]=useState<string[]>([]);
 const saving=useRef(false);
 const editVersion=useRef(0);
 const [saveEpoch,setSaveEpoch]=useState(0);
 const refresh=useCallback(async()=>{const data=await json("/api/admin/bulletins") as Bulletin[];setItems(data);setSignedIn(true);return data;},[]);
 useEffect(()=>{let active=true;json("/api/admin/bulletins").then((data:Bulletin[])=>{if(active){setItems(data);setSignedIn(true);}}).catch(()=>{if(active)setSignedIn(false);}).finally(()=>{if(active)setReady(true);});return()=>{active=false;};},[]);
 useEffect(()=>{if(!signedIn)return;json("/api/admin/events").then((data:ChurchEvent[])=>setEvents(data.filter(e=>e.status==="published"))).catch(()=>setEvents([]));json("/api/admin/announcements").then((data:Announcement[])=>setAnnouncements(data)).catch(()=>setAnnouncements([]));},[signedIn]);
 useEffect(()=>{let active=true;if(!signedIn||!current?.sunday_date)return;
  const date=current.sunday_date;
  fetch("/api/admin/sunday-services?date="+encodeURIComponent(date),{credentials:"same-origin",cache:"no-store"})
   .then(async res=>{const data=await res.json().catch(()=>[]);if(!res.ok)throw new Error("Unable to load saved Sunday service.");return data as SundayService[];})
   .then(rows=>{if(active){setService(rows[0]||null);setServiceError("");}})
   .catch(()=>{if(active){setService(null);setServiceError("Service details could not be loaded.");}});
  return()=>{active=false;};
 },[signedIn,current?.sunday_date]);
 const insertService=()=>{
  if(!current||!service||!service.include_in_bulletin)return;
  if(service.sunday_date!==current.sunday_date){setError("The service date does not match this bulletin.");return;}
  if(current.status==="published"&&!window.confirm("This bulletin is published. Update its content anyway?"))return;
  const content=serviceBulletinText(service);
  if(!content.sermon&&!content.order){setError("Add sermon information or an order of worship before importing.");return;}
  if(content.sermon.length>3000||content.order.length>3000){setError("Service content is too long for a bulletin block. Shorten the sermon summary or order notes.");return;}
  const markerS="SUNDAY_SERVICE_SERMON",markerO="SUNDAY_SERVICE_ORDER";
  const existing=current.blocks.filter(b=>b.title===markerS||b.title===markerO);
  if(existing.length&&!window.confirm("Replace the existing imported service blocks with the latest saved service details?"))return;
  const blocks=current.blocks.filter(b=>b.title!==markerS&&b.title!==markerO);
  const next:BulletinBlock[]=[];
  if(content.sermon)next.push({id:existing.find(b=>b.title===markerS)?.id||crypto.randomUUID(),kind:"text",panel:existing.find(b=>b.title===markerS)?.panel||"inside-left",title:markerS,body:"SERMON\\n"+content.sermon,url:""});
  if(content.order)next.push({id:existing.find(b=>b.title===markerO)?.id||crypto.randomUUID(),kind:"text",panel:existing.find(b=>b.title===markerO)?.panel||"inside-right",title:markerO,body:"ORDER OF WORSHIP\\n"+content.order,url:""});
  if(blocks.length+next.length>35){setError("The bulletin has reached its 35-block limit. Remove some content before importing.");return;}
  edit(v=>({...v,blocks:[...blocks,...next]}));setWorkspaceTab("bulletin");
  setNotice("Service details added to the bulletin. Review the print layout and save your changes.");
 };
 const edit=(change:(v:Editor)=>Editor)=>{editVersion.current++;setCurrent(v=>v?change(v):v);setDirty(true);setNotice("");};
 const update=(id:string,part:Partial<BulletinBlock>)=>edit(v=>({...v,blocks:v.blocks.map(b=>b.id===id?{...b,...part}:b)}));
 const open=(b:Bulletin)=>{if(dirty&&!window.confirm("Discard unsaved edits?"))return;setWorkspaceTab("bulletin");setLibraryOpen(false);editVersion.current++;setCurrent({id:b.id,title:b.title,sunday_date:b.sunday_date,layout:b.layout,status:b.status,blocks:normalizePanels(b.blocks)});setDirty(false);setError("");setNotice("");};
 useEffect(()=>{
  if(!signedIn||!ready)return;
  const query=window.location.search;
  if(handledQuery.current===query)return;
  let cancelled=false;
  // A deferred state update avoids a cascading render from the effect body.
  void Promise.resolve().then(()=>{
   if(cancelled)return;
   const params=new URLSearchParams(query);
   const target=params.get("bulletin");
   if(target){
    const match=items.find(b=>b.id===target);
    if(match){setLibraryOpen(false);setCurrent({id:match.id,title:match.title,sunday_date:match.sunday_date,layout:match.layout,status:match.status,blocks:normalizePanels(match.blocks)});setWorkspaceTab(params.get("tab")==="inserts"?"inserts":"bulletin");setDirty(false);setError("");}
    else setError("That bulletin could not be found in the loaded archive.");
   }else if(params.get("new")==="1"){
    const next=makeEditor();const requestedDate=params.get("date");if(requestedDate&&/^\\d{4}-\\d{2}-\\d{2}$/.test(requestedDate))next.sunday_date=requestedDate;setLibraryOpen(false);setCurrent({...next,blocks:normalizePanels(next.blocks)});setDirty(true);setActivePanel("inside-left");
   }
   handledQuery.current=query;
  });
  return()=>{cancelled=true;};
 },[ready,signedIn,items]);
 const newBulletin=()=>{if(dirty&&!window.confirm("Discard unsaved edits?"))return;setWorkspaceTab("bulletin");setLibraryOpen(false);editVersion.current++;setCurrent(v=>{void v;const n=makeEditor();return {...n,blocks:normalizePanels(n.blocks)};});setActivePanel("inside-left");setDirty(true);setError("");setNotice("");};
 const duplicate=()=>{if(!current)return;setWorkspaceTab("bulletin");setLibraryOpen(false);editVersion.current++;setCurrent({...current,id:null,title:current.title+" (copy)",status:"draft",sunday_date:nextSunday(),blocks:normalizePanels(current.blocks).map(b=>({...b,id:crypto.randomUUID()}))});setDirty(true);setNotice("Copy prepared. Save to create it.");};
 async function save(value:Editor,quiet=false){
  if(saving.current)return; saving.current=true;const version=editVersion.current;if(!quiet)setBusy(true);setError("");
  try {
   const url=value.id?"/api/admin/bulletins/"+value.id:"/api/admin/bulletins";
   const b=await json(url,{method:value.id?"PATCH":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(value)}) as Bulletin;
   setCurrent(v=>v&&v.id===value.id?{...v,id:b.id}:v);
   // Keep pending changes when editing continues during a save.
   setDirty(editVersion.current!==version);
   setItems(list=>[b,...list.filter(x=>x.id!==b.id)].sort((a,z)=>z.sunday_date.localeCompare(a.sunday_date)));
   setNotice(quiet?"Saved automatically.":"Bulletin saved.");
  }catch(e){setError(e instanceof Error?e.message:"Save failed.");}
  finally{saving.current=false;setSaveEpoch(v=>v+1);if(!quiet)setBusy(false);}
 }
 // Autosave an existing bulletin; new bulletins are saved explicitly to establish a record.
 useEffect(()=>{if(!dirty||!current?.id||!signedIn||saving.current)return;const copy=current;const timeout=setTimeout(()=>{void save(copy,true);},1800);return()=>clearTimeout(timeout);},[current,dirty,signedIn,saveEpoch]);
 async function signIn(e:FormEvent){e.preventDefault();setBusy(true);setError("");try{await json("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(login)});await refresh();setLogin({email:"",password:""});}catch(err){setError(err instanceof Error?err.message:"Unable to sign in.");}finally{setBusy(false);}}
 async function signOut(){if(dirty&&!window.confirm("Discard unsaved changes?"))return;setBusy(true);try{await json("/api/admin/logout",{method:"POST"});}catch{}setSignedIn(false);setItems([]);setCurrent(null);setBusy(false);}
 async function remove(){if(!current?.id||!window.confirm("Permanently delete this bulletin?"))return;setBusy(true);try{await json("/api/admin/bulletins/"+current.id,{method:"DELETE"});setItems(v=>v.filter(x=>x.id!==current.id));setCurrent(null);setDirty(false);setNotice("Bulletin deleted.");}catch(e){setError(e instanceof Error?e.message:"Unable to delete.");}finally{setBusy(false);}}

 const addAnnouncement=(id:string)=>{
 const a=announcements.find(x=>x.id===id);
 if(!a||!current||!availableForBulletin(a,current.sunday_date))return;
 edit(v=>({...v,blocks:[...v.blocks,{id:crypto.randomUUID(),kind:"text",panel:activePanel,title:a.title,body:a.title+(a.event_starts_on?"\n"+announcementEventDate(a):"")+"\n"+a.body+(a.link_url?"\n"+a.link_url:""),url:""}]}));
 };
 const addEvent=(eventId:string)=>{const e=events.find(v=>v.id===eventId);if(!e)return;const d=new Intl.DateTimeFormat("en-US",{dateStyle:"medium",timeStyle:"short",timeZone:"America/New_York"}).format(new Date(e.starts_at));edit(v=>({...v,blocks:[...v.blocks,{id:crypto.randomUUID(),kind:"event",panel:activePanel,title:e.title,body:d+(e.location?" · "+e.location:""),url:"https://saltlightchurch.vercel.app/events/"+e.id}]}));};
 useEffect(()=>{
  if(!current)return;
  // Use the exact US Letter print dimensions in the on-screen preview so fitting
  // is measured against the same paper geometry the printer will use.
  const panels=Array.from(document.querySelectorAll<HTMLElement>(".bulletin-print .bulletin-panel[data-panel], .bulletin-print--letter .bulletin-page[data-panel]"));
  if(!panels.length)return;
  let cancelled=false;
  const inspect=()=>{
   if(cancelled)return;
   const problems:string[]=[];
   for(const panel of panels){
    const contents=panel.querySelector<HTMLElement>(".bulletin-fit-content");
    if(!contents)continue;
    // Only scale the printed composition. Keep titles and QR codes legible;
    // block printing if even the minimum fit cannot contain the material.
    let scale=1;
    contents.style.zoom="1";
    while(scale>0.76&&(panel.scrollHeight>panel.clientHeight+2||panel.scrollWidth>panel.clientWidth+2)){
     scale=Math.max(0.76,Math.round((scale-0.04)*100)/100);
     contents.style.zoom=String(scale);
    }
    if(panel.scrollHeight>panel.clientHeight+2||panel.scrollWidth>panel.clientWidth+2)problems.push(panel.dataset.panel||"page");
    panel.dataset.fit=scale===1?"standard":"reduced";
    panel.dataset.fitPercent=String(Math.round(scale*100));
   }
   setOverflows(old=>old.join("|")===problems.join("|")?old:problems);
  };
  const resize=new ResizeObserver(()=>inspect());
  panels.forEach(panel=>resize.observe(panel));
  const images=Array.from(document.querySelectorAll<HTMLImageElement>(".bulletin-print img"));
  images.forEach(image=>image.addEventListener("load",inspect));
  inspect();
  void document.fonts?.ready.then(()=>{if(!cancelled)inspect();}).catch(()=>{});
  return ()=>{cancelled=true;resize.disconnect();images.forEach(image=>image.removeEventListener("load",inspect));};
 },[current]);
 const years=Array.from(new Set(items.map(x=>x.sunday_date.slice(0,4)))).sort((a,b)=>b.localeCompare(a));
 const matchingBulletins=items.filter(b=>(historyStatus==="all"||b.status===historyStatus)
  &&(historyYear==="all"||b.sunday_date.startsWith(historyYear))
  &&(!historyQuery.trim()||(b.title+" "+b.sunday_date).toLowerCase().includes(historyQuery.toLowerCase().trim())))
  .sort((a,b)=>b.sunday_date.localeCompare(a.sunday_date)||b.updated_at.localeCompare(a.updated_at));
 const panelContent=current?panelBlocks(current.blocks,activePanel):[];
 const completion=current?bulletinPanels.filter(panel=>panelBlocks(current.blocks,panel).length>0).length:0;
 const goTo=(section:"editor"|"preview")=>{setWorkspaceTab("bulletin");window.setTimeout(()=>{const node=section==="editor"?editorSection.current:previewSection.current;node?.scrollIntoView({behavior:"smooth",block:"start"});},50);};
 const selectCanvasBlock=(block:BulletinBlock)=>{
  setSelectedCanvasBlock(block.id);setActivePanel(block.panel||"inside-left");
  window.setTimeout(()=>document.getElementById("bulletin-block-"+block.id)?.scrollIntoView({behavior:"smooth",block:"center"}),70);
 };
 const addCanvasBlock=(kind:BulletinKind,panel:BulletinPanel,beforeId?:string)=>{
  const next=createBlock(kind,panel);
  edit(v=>{const blocks=normalizePanels(v.blocks);const pos=beforeId?blocks.findIndex(b=>b.id===beforeId):-1;
   if(pos>=0)blocks.splice(pos,0,next);else blocks.push(next);
   return {...v,blocks};});
  setActivePanel(panel);setSelectedCanvasBlock(next.id);
 };
 const dropCanvasBlock=(e:React.DragEvent<HTMLElement>,panel:BulletinPanel,beforeId?:string)=>{
  e.preventDefault();e.stopPropagation();
  const kind=e.dataTransfer.getData("application/x-salt-bulletin-kind") as BulletinKind;
  if(bulletinKinds.includes(kind)){addCanvasBlock(kind,panel,beforeId);setDrag(null);return;}
  const id=e.dataTransfer.getData("application/x-salt-bulletin-block")||drag;
  if(!id||!current)return;
  edit(v=>{const blocks=normalizePanels(v.blocks);const from=blocks.findIndex(b=>b.id===id);
   if(from<0||id===beforeId)return v;
   const [moved]=blocks.splice(from,1);moved.panel=panel;
   const insertAt=beforeId?blocks.findIndex(b=>b.id===beforeId):-1;
   if(insertAt>=0)blocks.splice(insertAt,0,moved);else blocks.push(moved);
   return {...v,blocks};});
  setDrag(null);setActivePanel(panel);setSelectedCanvasBlock(id);
 };
 const moveWithin=(id:string,target:string)=>{
  if(!current||id===target)return;
  edit(v=>{const blocks=normalizePanels(v.blocks);const from=blocks.findIndex(b=>b.id===id),to=blocks.findIndex(b=>b.id===target);if(from<0||to<0)return v;
   const [picked]=blocks.splice(from,1);picked.panel=activePanel;blocks.splice(to,0,picked);return {...v,blocks};});
 };
 const setBlockPanel=(id:string,panel:BulletinPanel)=>edit(v=>({...v,blocks:normalizePanels(v.blocks).map(b=>b.id===id?{...b,panel}:b)}));
 return <div className="church-admin-wrap bulletin-studio">
 <div className="church-admin-header"><p className="eyebrow dark">SUNDAY PUBLISHING / EDITOR</p><h1>Bulletin Editor</h1><p>Edit your Sunday bulletin, prepare announcement inserts and review the print layout.</p><Link href="/admin/sunday" className="salt-button salt-button--dark bulletin-no-print">← Return to Sunday Publishing Center</Link></div>
 {!ready?<p>Checking staff access…</p>:!signedIn?<section className="church-admin-panel"><h2>Administrator sign in</h2><form className="church-event-form" onSubmit={signIn}><label>Email<input required type="email" autoComplete="username" value={login.email} onChange={e=>setLogin({...login,email:e.target.value})}/></label><label>Password<input required type="password" autoComplete="current-password" value={login.password} onChange={e=>setLogin({...login,password:e.target.value})}/></label><button className="salt-button salt-button--dark" disabled={busy}>Sign in</button></form></section>:<>
 <nav className="church-admin-toolbar bulletin-no-print" aria-label="Sunday publishing navigation"><Link href="/admin/sunday">Sunday overview</Link><Link href="/admin/announcements">Announcements</Link><Link href="/admin/events">Events</Link><Link href="/admin/media">Media</Link><button onClick={signOut} disabled={busy}>Sign out</button></nav>
 <div className="bulletin-studio-command bulletin-no-print" id="bulletin-studio-top">
  <div><p className="bulletin-library-kicker">BULLETIN WORKSPACE</p><strong>{current?current.title:"Bulletin library"}</strong><span>{current?longDate(current.sunday_date):"Create a new bulletin or continue a saved edition"}</span></div>
  <div className="bulletin-studio-command-actions">
   <button type="button" aria-expanded={libraryOpen} onClick={()=>{setLibraryOpen(v=>!v);}}>{libraryOpen?"Hide library":"Browse library"}</button>
   {current&&<><button type="button" onClick={()=>goTo("editor")}>Edit content</button><button type="button" aria-pressed={workspaceTab==="inserts"} onClick={()=>setWorkspaceTab("inserts")}>Announcement inserts</button><button type="button" onClick={()=>goTo("preview")}>View print preview</button><span className={"bulletin-status-pill"+(dirty?" is-unsaved":"")}>{dirty?"Unsaved changes":current.status==="published"?"Final / approved":"Draft · Saved"}</span></>}
  </div>
 </div>
 {current&&<div className="bulletin-workspace-tabs bulletin-no-print" role="group" aria-label="Bulletin Studio workspace">
  <button type="button" aria-pressed={workspaceTab==="bulletin"} onClick={()=>setWorkspaceTab("bulletin")}>Four-panel bulletin</button>
  <button type="button" aria-pressed={workspaceTab==="inserts"} onClick={()=>setWorkspaceTab("inserts")}>Announcement inserts</button>
 </div>}
 {workspaceTab==="bulletin"&&<div className="bulletin-workspace">
 {libraryOpen&&<aside className="church-admin-panel bulletin-sidebar bulletin-no-print" aria-label="Saved bulletin library">
  <div className="bulletin-library-heading"><div><p className="bulletin-library-kicker">YOUR BULLETIN LIBRARY</p><h2>Saved bulletins</h2><p className="church-form-hint">Find a previous Sunday, continue a draft, or start a new edition.</p></div><button type="button" className="salt-button salt-button--dark" onClick={newBulletin}>+ New bulletin</button></div>
  <div className="bulletin-history-filters" role="search" aria-label="Filter saved bulletins">
   <label>Search<input type="search" value={historyQuery} onChange={e=>setHistoryQuery(e.target.value)} placeholder="Title or YYYY-MM-DD"/></label>
   <label>Status<select value={historyStatus} onChange={e=>setHistoryStatus(e.target.value as "all"|"draft"|"published")}><option value="all">All statuses</option><option value="draft">Drafts</option><option value="published">Final / approved</option></select></label>
   <label>Year<select value={historyYear} onChange={e=>setHistoryYear(e.target.value)}><option value="all">All years</option>{years.map(y=><option key={y} value={y}>{y}</option>)}</select></label>
  </div>
  <p className="church-form-hint" role="status">Showing {matchingBulletins.length} of {items.length} loaded bulletins</p>
  {items.length===0?<p className="bulletin-library-empty">No saved bulletins yet. Create your first Sunday edition to begin.</p>:matchingBulletins.length===0?<p className="bulletin-library-empty">No bulletins match these filters.</p>:<div className="bulletin-library">{matchingBulletins.map(b=><button key={b.id} type="button" className={current?.id===b.id?"is-active":""} onClick={()=>open(b)}><strong>{b.title}</strong><span>{longDate(b.sunday_date)}</span><span>{b.status==="published"?"Final / approved":"Draft"}</span></button>)}</div>}
 </aside>}
 <div className="bulletin-main">
 {!current?<section className="church-admin-panel bulletin-empty-editor bulletin-no-print"><div className="bulletin-empty-icon" aria-hidden="true">✦</div><p className="bulletin-library-kicker">READY WHEN YOU ARE</p><h2>Start your next Sunday bulletin</h2><p>Open a saved bulletin above to make changes, or create a new edition with editable sample blocks.</p><button type="button" className="salt-button salt-button--dark" onClick={newBulletin}>Create a new bulletin</button></section>:<>
 <div className="bulletin-studio-progress bulletin-no-print" aria-label="Bulletin setup progress"><div><p className="bulletin-library-kicker">CURRENT EDITION</p><h2>{current.title}</h2><span>{longDate(current.sunday_date)} · {current.layout==="folded"?"Four-panel folded":"Full-page letter"}</span></div><div className="bulletin-progress-indicator"><strong>{completion} of 4</strong><span>panels with content</span><div className="bulletin-progress-track"><span style={{width:(completion/4*100)+"%"}}/></div></div></div>
 <section className="church-admin-panel bulletin-settings bulletin-no-print" ref={editorSection} id="bulletin-editor">
 <div className="bulletin-heading"><div><p className="bulletin-library-kicker">STEP 1 · EDITION SETTINGS</p><h2>Bulletin details</h2><p className="church-form-hint">Name this edition, choose a Sunday, and decide how it will print.</p></div><span className={"bulletin-status-pill"+(dirty?" is-unsaved":"")}>{dirty?"Unsaved changes":current.status==="published"?"Final / approved":"Saved"}</span></div>
 <div className="bulletin-fields"><label>Bulletin title<input maxLength={150} value={current.title} onChange={e=>edit(v=>({...v,title:e.target.value}))}/></label><label>Sunday date<input type="date" value={current.sunday_date} onChange={e=>edit(v=>({...v,sunday_date:e.target.value}))}/></label><label>Print format<select value={current.layout} onChange={e=>edit(v=>({...v,layout:e.target.value as BulletinLayout}))}><option value="folded">Four-panel folded</option><option value="letter">Full-page letter</option></select></label><label>Status<select value={current.status} onChange={e=>edit(v=>({...v,status:e.target.value as BulletinStatus}))}><option value="draft">Draft</option><option value="published">Final / approved</option></select></label></div>
 <div className="bulletin-actions"><button type="button" className="salt-button salt-button--dark" disabled={busy} onClick={()=>void save(current)}>{busy?"Saving…":"Save bulletin"}</button><button type="button" onClick={duplicate}>Duplicate</button><button type="button" disabled={!current.id} onClick={remove}>Delete</button><button type="button" disabled={dirty||!current.id||(overflows.length>0)} onClick={()=>window.print()}>Print / Save PDF</button></div>
 {dirty&&<p className="church-form-hint">Save changes before printing. Existing bulletins autosave shortly after editing.</p>}
 </section>
 <section className="church-admin-panel bulletin-blocks bulletin-no-print">
  <div className="bulletin-editor-intro"><p className="bulletin-library-kicker">STEP 2 · BUILD YOUR CONTENT</p><h2>Visual bulletin builder</h2><p>Arrange content directly on the four-page canvas. Drag blocks within or between pages, or select a block to edit its details below.</p></div>
 <div className="bulletin-canvas-toolbar"><div><strong>Page canvas</strong><span>Preview and arrange your bulletin before printing</span></div><button type="button" aria-pressed={canvasMode} onClick={()=>setCanvasMode(v=>!v)}>{canvasMode?"Hide visual canvas":"Show visual canvas"}</button></div>
 {canvasMode&&<div className="bulletin-canvas-layout" aria-label="Interactive bulletin layout">
  {bulletinPanels.map(panel=><section className={"bulletin-canvas-page"+(activePanel===panel?" is-current":"")} key={panel}
    aria-label={panelNames[panel]} onDragOver={e=>e.preventDefault()} onDrop={e=>dropCanvasBlock(e,panel)}
    onClick={()=>setActivePanel(panel)}>
   <div className="bulletin-canvas-page-head"><strong>{panelNames[panel]}</strong><span>{panelBlocks(current.blocks,panel).length} blocks</span></div>
   {panel==="cover"&&<div className="bulletin-canvas-brand"><Image src="/images/brand/salt-and-light-primary.png" alt="Salt & Light Church" width={170} height={52}/><small>{longDate(current.sunday_date)}</small></div>}
   {panel==="back"&&<div className="bulletin-canvas-brand bulletin-canvas-back"><strong>YOU&apos;RE WELCOME HERE</strong><small>Worship · Community · Service</small></div>}
   <div className="bulletin-canvas-blocks">
   {panelBlocks(current.blocks,panel).map((block,index)=><div key={block.id}
     className={"bulletin-canvas-block"+(selectedCanvasBlock===block.id?" is-selected":"")}
     draggable onDragStart={e=>{setDrag(block.id);e.dataTransfer.setData("application/x-salt-bulletin-block",block.id);e.dataTransfer.effectAllowed="move";}}
     onDragEnd={()=>setDrag(null)}
     onDragOver={e=>{e.preventDefault();e.stopPropagation();}}
     onDrop={e=>dropCanvasBlock(e,panel,block.id)}>
     <button type="button" className="bulletin-canvas-select" aria-label={"Edit "+kindLabels[block.kind]+" on "+panelNames[panel]}
      onClick={e=>{e.stopPropagation();selectCanvasBlock(block);}}>
       <span className="bulletin-canvas-grip" aria-hidden="true">⠿</span>
       <span className="bulletin-canvas-block-content"><span className="bulletin-canvas-block-type">{index+1}. {kindLabels[block.kind]}</span>
       {block.kind==="heading"?<strong>{block.title||"Untitled heading"}</strong>:
       block.kind==="divider"?<span className="bulletin-canvas-line"/>:
       block.kind==="image"?<span>{block.url?"Image · "+(block.title||"Church image"):"Choose an image"}</span>:
       block.kind==="qr"?<span>{block.title||"QR code"}</span>:
       <span>{block.title?block.title+" · ":""}{block.body?block.body.slice(0,110):"Select to add details"}</span>}</span>
     </button>
     <div className="bulletin-canvas-block-actions"><button type="button" aria-label="Move block up" disabled={index===0} onClick={()=>moveWithin(block.id,panelBlocks(current.blocks,panel)[index-1].id)}>↑</button><button type="button" aria-label="Move block down" disabled={index===panelBlocks(current.blocks,panel).length-1} onClick={()=>moveWithin(block.id,panelBlocks(current.blocks,panel)[index+1].id)}>↓</button></div>
    </div>)}
   {panelBlocks(current.blocks,panel).length===0&&<p className="bulletin-canvas-placeholder">Drop a block here to fill this page.</p>}
   </div>
   <div className="bulletin-canvas-page-footer"><button type="button" onClick={e=>{e.stopPropagation();addCanvasBlock("text",panel);}}>+ Add paragraph</button></div>
  </section>)}
 </div>}
 <p className="bulletin-canvas-tip">Tip: Drag a content block onto another page to move it. Drop it onto an existing block to place it before that block. Use the up/down arrows for keyboard-friendly ordering. The canvas uses ordered blocks; final page geometry is controlled by the print template.</p>
  <div className="bulletin-panel-guide"><strong>Choose a page</strong><span>{panelNames[activePanel]} · {panelContent.length} {panelContent.length===1?"block":"blocks"}</span></div>
  <div className="bulletin-panel-tabs" role="group" aria-label="Select bulletin panel">{bulletinPanels.map(panel=><button type="button" key={panel} aria-pressed={activePanel===panel} onClick={()=>setActivePanel(panel)} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(drag)setBlockPanel(drag,panel);setDrag(null);}}>{panelNames[panel]} <span>({current.blocks.filter(b=>normalizePanels(current.blocks).find(x=>x.id===b.id)?.panel===panel).length})</span></button>)}</div>
  {current&&<div className="church-admin-panel bulletin-service-source bulletin-no-print" style={{margin:"16px 0",padding:"18px",borderRadius:10}}>
   <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}>
    <div><strong>Sunday sermon &amp; service</strong><p className="church-form-hint">{service?service.sermon_title||"Service details saved":serviceError||"No service details saved for this Sunday yet."} {service?.status==="ready"?"· Ready":service?"· Draft":""}</p></div>
    <div style={{display:"flex",gap:9,flexWrap:"wrap",alignItems:"center"}}>
     <Link className="salt-button" href={"/admin/sunday/service?date="+encodeURIComponent(current.sunday_date)}>Edit service details</Link>
     <button className="salt-button salt-button--dark" type="button" disabled={!service?.include_in_bulletin} onClick={insertService}>Insert / refresh in bulletin</button>
    </div>
   </div>
   <p className="church-form-hint">Inserts a copy of saved sermon and worship-order details as editable blocks. Existing imported service blocks are replaced, not duplicated. Other bulletin content is preserved.</p>
  </div>}
  <div className="bulletin-block-palette"><div className="bulletin-panel-guide"><strong>Add a content block</strong><span>New blocks go to {panelNames[activePanel].toLowerCase()}</span></div><div className="bulletin-add">{bulletinKinds.map(kind=><button type="button" key={kind} draggable onDragStart={e=>{e.dataTransfer.setData("application/x-salt-bulletin-kind",kind);e.dataTransfer.effectAllowed="copy";}} onClick={()=>addCanvasBlock(kind,activePanel)}><span className="bulletin-palette-plus" aria-hidden="true">+</span>{kindLabels[kind]}</button>)}</div></div>
  {events.length>0&&<label className="bulletin-event-picker">Insert upcoming event<select defaultValue="" onChange={e=>{addEvent(e.target.value);e.target.value="";}}><option value="">Choose event…</option>{events.filter(e=>new Date(e.starts_at)>new Date()).slice(0,100).map(e=><option key={e.id} value={e.id}>{e.title} — {new Date(e.starts_at).toLocaleDateString()}</option>)}</select></label>}
  {current&&<label className="bulletin-event-picker">Insert approved announcement<select defaultValue="" onChange={e=>{addAnnouncement(e.target.value);e.target.value="";}}><option value="">Choose announcement…</option>{announcements.filter(a=>availableForBulletin(a,current.sunday_date)).map(a=><option key={a.id} value={a.id}>{a.title}</option>)}</select></label>}
  <p className="church-form-hint">Only announcements approved for this Sunday appear here. Select one to insert it as an editable text block; it is not added automatically. Later edits to the announcement do not overwrite saved bulletins.</p>
  <div className="bulletin-blocks-heading"><strong>{panelNames[activePanel]} blocks</strong><span>{panelContent.length} total</span></div>
  {panelContent.length===0&&<div className="bulletin-panel-empty"><strong>No blocks on this page yet</strong><p>Use the buttons above to add a heading, paragraph, image, event or other content.</p></div>}
  <div className="bulletin-block-list">{panelContent.map((block,index)=><div className={"bulletin-block-editor"+(selectedCanvasBlock===block.id?" is-selected":"")} id={"bulletin-block-"+block.id} key={block.id} draggable onDragStart={e=>{setDrag(block.id);e.dataTransfer.effectAllowed="move";}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(drag)moveWithin(drag,block.id);setDrag(null);}} onDragEnd={()=>setDrag(null)}>
   <div className="bulletin-block-bar"><span aria-hidden="true">⠿</span><strong>{index+1}. {kindLabels[block.kind]}{block.title?" · "+block.title.slice(0,48):""}</strong><div><button type="button" aria-label="Move block up" disabled={index===0} onClick={()=>moveWithin(block.id,panelContent[index-1].id)}>↑</button><button type="button" aria-label="Move block down" disabled={index===panelContent.length-1} onClick={()=>moveWithin(block.id,panelContent[index+1].id)}>↓</button><button type="button" aria-label="Remove block" onClick={()=>edit(v=>({...v,blocks:v.blocks.filter(b=>b.id!==block.id)}))}>Remove</button></div></div>
   <label>Panel<select value={block.panel||activePanel} onChange={e=>setBlockPanel(block.id,e.target.value as BulletinPanel)}>{bulletinPanels.map(p=><option key={p} value={p}>{panelNames[p]}</option>)}</select></label>
   {block.kind!=="divider"&&block.kind!=="text"&&<label>{block.kind==="image"?"Caption":block.kind==="heading"?"Heading":"Title"}<input value={block.title} maxLength={180} onChange={e=>update(block.id,{title:e.target.value})}/></label>}
   {["text","event","link"].includes(block.kind)&&<label>{block.kind==="text"?"Paragraph":"Details"}<textarea rows={3} maxLength={3000} value={block.body} onChange={e=>update(block.id,{body:e.target.value})}/></label>}
   {block.kind==="image"&&<MediaPicker value={block.url} onChoose={url=>update(block.id,{url})}/>}
   {["image","link","event","qr"].includes(block.kind)&&<label>{block.kind==="image"?"Image URL (https://…)":block.kind==="qr"?"QR destination (public URL)":"Web link (optional)"}<input type="url" maxLength={500} placeholder="https://" value={block.url} onChange={e=>update(block.id,{url:e.target.value})}/></label>}
  </div>)}</div>
 </section>
 </>}
 </div></div>}
 </>}
 {error&&<p role="alert" className="church-admin-error bulletin-no-print">{error}</p>}{notice&&<p role="status" className="church-admin-notice bulletin-no-print">{notice}</p>}
 {signedIn&&workspaceTab==="inserts"&&current?.id&&<BulletinInsertStudio key={current.id} bulletinId={current.id} sundayDate={longDate(current.sunday_date)}/>}
 {signedIn&&workspaceTab==="inserts"&&current&&!current.id&&<section id="bulletin-inserts" className="church-admin-panel bulletin-no-print bulletin-insert-save-first"><h2>Save the bulletin to add inserts</h2><p>Announcement slicks are attached to a saved Sunday edition. Return to the four-panel bulletin and choose <strong>Save bulletin</strong> first. You can then create full-, half-, or quarter-page inserts here.</p><button type="button" className="salt-button salt-button--dark" onClick={()=>setWorkspaceTab("bulletin")}>Return to bulletin editor</button></section>}
 {signedIn&&current&&workspaceTab==="bulletin"&&<section className="bulletin-preview-wrap" ref={previewSection} id="bulletin-preview">
 <style media="print">{`@page { size: ${current.layout==="folded"?"11in 8.5in":"8.5in 11in"}; margin: 0; }`}</style>
 <div className="bulletin-preview-toolbar bulletin-no-print"><div><p className="bulletin-library-kicker">STEP 3 · REVIEW</p><h2>Print preview</h2><p>Content automatically scales within each printed panel, down to a readable limit. Folded: US Letter landscape, duplex flip on short edge. Full page: US Letter portrait. Use Print → Save as PDF to export.</p></div><div className="bulletin-preview-actions"><button type="button" onClick={()=>goTo("editor")}>Back to editor</button><button type="button" className="bulletin-preview-print" disabled={busy||dirty||!current.id||(current.layout==="folded"&&overflows.length>0)} onClick={()=>window.print()}>Print / Save PDF</button></div></div>
 {overflows.length>0&&<p className="church-admin-error bulletin-no-print" role="alert">Automatic fitting reached its readability limit on: {overflows.map(x=>panelNames[x as BulletinPanel]||"Full page").join(", ")}. Move or shorten content before printing.</p>}
 <p className="bulletin-qr-disclaimer bulletin-no-print">QR codes use a public third-party image service. Use only public URLs; confirm the printed code scans before distributing.</p>
 <BulletinPrint value={current}/>
 </section>}
 </div>;
}

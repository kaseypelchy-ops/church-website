"use client";
import Link from "next/link";
import Image from "next/image";
import {FormEvent,useCallback,useEffect,useRef,useState} from "react";
import {Bulletin,BulletinBlock,BulletinKind,BulletinLayout,BulletinStatus,bulletinKinds,createBlock,initialBlocks,longDate,nextSunday} from "@/lib/bulletins";
import type {ChurchEvent} from "@/lib/church-events";
type Editor={id:string|null;title:string;sunday_date:string;layout:BulletinLayout;status:BulletinStatus;blocks:BulletinBlock[]};
const makeEditor=():Editor=>({id:null,title:"Sunday Bulletin",sunday_date:nextSunday(),layout:"folded",status:"draft",blocks:initialBlocks()});
const kindLabels:Record<BulletinKind,string>={heading:"Heading",text:"Paragraph",event:"Church event",image:"Image",divider:"Divider",link:"Link"};
async function json(url:string,init?:RequestInit){
 const res=await fetch(url,{...init,credentials:"same-origin",cache:"no-store"});
 const body=await res.json().catch(()=>({}));if(!res.ok)throw Object.assign(new Error(body.error||"Request failed"),{status:res.status});return body;
}
function PrintedBlock({block}:{block:BulletinBlock}){
 if(block.kind==="divider")return <hr className="bulletin-rule"/>;
 if(block.kind==="image")return block.url?<figure className="bulletin-image"><Image unoptimized src={block.url} width={800} height={440} alt={block.title||"Church bulletin illustration"}/>{block.title&&<figcaption>{block.title}</figcaption>}</figure>:null;
 if(block.kind==="heading")return <h3>{block.title}</h3>;
 if(block.kind==="link")return <p className="bulletin-link"><strong>{block.title||"Learn more"}:</strong> {block.url||block.body}</p>;
 if(block.kind==="event")return <div className="bulletin-event"><strong>{block.title}</strong><p>{block.body}</p>{block.url&&<small>{block.url}</small>}</div>;
 return <p className="bulletin-paragraph">{block.body}</p>;
}
function BulletinPrint({value}:{value:Editor}){
 const cover=<div className="bulletin-cover"><div className="bulletin-mark">SALT & LIGHT CHURCH</div><h2>{value.title}</h2><p>{longDate(value.sunday_date)}</p><div className="bulletin-cover-bottom">WORSHIP · COMMUNITY · SERVICE</div></div>;
 const body=<div className="bulletin-print-content">{value.blocks.map(block=><PrintedBlock key={block.id} block={block}/>)}</div>;
 const middle=Math.ceil(value.blocks.length/2);
 const insideLeft=<div className="bulletin-print-content">{value.blocks.slice(0,middle).map(block=><PrintedBlock key={block.id} block={block}/>)}</div>;
 const insideRight=<div className="bulletin-print-content">{value.blocks.slice(middle).map(block=><PrintedBlock key={block.id} block={block}/>)}</div>;
 const footer=<div className="bulletin-print-footer">Salt & Light Church · Port Allegany, Pennsylvania · Sunday Worship 10:00 AM</div>;
 if(value.layout==="letter")return <div className="bulletin-print bulletin-print--letter"><div className="bulletin-page">{cover}{body}{footer}</div></div>;
 // Four panels, printing landscape duplex and folding at the center. Panel order is cover/back on the outside.
 return <div className="bulletin-print bulletin-print--folded">
  <div className="bulletin-sheet"><div className="bulletin-panel bulletin-panel--back"><h3>Salt & Light Church</h3><p>Worship together. Grow in faith. Serve our neighbors.</p>{footer}</div><div className="bulletin-panel">{cover}</div></div>
  <div className="bulletin-sheet"><div className="bulletin-panel">{insideLeft}</div><div className="bulletin-panel">{insideRight}<h3>Connect with us</h3><p>Sunday Worship · 10:00 AM</p><p>Children's Church · 10:00 AM</p><p>Port Allegany, Pennsylvania</p><p>Visit saltlightchurch.vercel.app for upcoming events and ways to serve.</p></div></div>
 </div>;
}
export function BulletinStudio(){
 const [ready,setReady]=useState(false),[signedIn,setSignedIn]=useState(false),[busy,setBusy]=useState(false);
 const [login,setLogin]=useState({email:"",password:""}),[items,setItems]=useState<Bulletin[]>([]),[events,setEvents]=useState<ChurchEvent[]>([]);
 const [current,setCurrent]=useState<Editor|null>(null),[dirty,setDirty]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [drag,setDrag]=useState<string|null>(null);
 const saving=useRef(false);
 const editVersion=useRef(0);
 const [saveEpoch,setSaveEpoch]=useState(0);
 const refresh=useCallback(async()=>{const data=await json("/api/admin/bulletins") as Bulletin[];setItems(data);setSignedIn(true);return data;},[]);
 useEffect(()=>{let active=true;json("/api/admin/bulletins").then((data:Bulletin[])=>{if(active){setItems(data);setSignedIn(true);}}).catch(()=>{if(active)setSignedIn(false);}).finally(()=>{if(active)setReady(true);});return()=>{active=false;};},[]);
 useEffect(()=>{if(!signedIn)return;json("/api/admin/events").then((data:ChurchEvent[])=>setEvents(data.filter(e=>e.status==="published"))).catch(()=>setEvents([]));},[signedIn]);
 const edit=(change:(v:Editor)=>Editor)=>{editVersion.current++;setCurrent(v=>v?change(v):v);setDirty(true);setNotice("");};
 const update=(id:string,part:Partial<BulletinBlock>)=>edit(v=>({...v,blocks:v.blocks.map(b=>b.id===id?{...b,...part}:b)}));
 const open=(b:Bulletin)=>{if(dirty&&!window.confirm("Discard unsaved edits?"))return;editVersion.current++;setCurrent({id:b.id,title:b.title,sunday_date:b.sunday_date,layout:b.layout,status:b.status,blocks:b.blocks});setDirty(false);setError("");setNotice("");};
 const newBulletin=()=>{if(dirty&&!window.confirm("Discard unsaved edits?"))return;editVersion.current++;setCurrent(makeEditor());setDirty(true);setError("");setNotice("");};
 const duplicate=()=>{if(!current)return;editVersion.current++;setCurrent({...current,id:null,title:current.title+" (copy)",status:"draft",sunday_date:nextSunday(),blocks:current.blocks.map(b=>({...b,id:crypto.randomUUID()}))});setDirty(true);setNotice("Copy prepared. Save to create it.");};
 async function save(value:Editor,quiet=false){
  if(saving.current)return; saving.current=true;const version=editVersion.current;if(!quiet)setBusy(true);setError("");
  try {
   const url=value.id?"/api/admin/bulletins/"+value.id:"/api/admin/bulletins";
   const b=await json(url,{method:value.id?"PATCH":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(value)}) as Bulletin;
   setCurrent(v=>v&&v.id===value.id&&JSON.stringify({...v,id:null})===JSON.stringify({...value,id:null})?{...v,id:b.id}:v);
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
 const move=(id:string,otherId:string)=>{if(id===otherId)return;edit(v=>{const blocks=[...v.blocks],from=blocks.findIndex(b=>b.id===id),to=blocks.findIndex(b=>b.id===otherId);if(from<0||to<0)return v;const [item]=blocks.splice(from,1);blocks.splice(to,0,item);return {...v,blocks};});};
 const addEvent=(eventId:string)=>{const e=events.find(v=>v.id===eventId);if(!e)return;const d=new Intl.DateTimeFormat("en-US",{dateStyle:"medium",timeStyle:"short",timeZone:"America/New_York"}).format(new Date(e.starts_at));edit(v=>({...v,blocks:[...v.blocks,{id:crypto.randomUUID(),kind:"event",title:e.title,body:d+(e.location?" · "+e.location:""),url:"https://saltlightchurch.vercel.app/events/"+e.id}]}));};
 return <div className="church-admin-wrap bulletin-studio">
 <div className="church-admin-header"><p className="eyebrow dark">SALT & LIGHT CHURCH</p><h1>Sunday Bulletin Studio</h1><p>Create, rearrange, reuse, and print church bulletins without design software.</p></div>
 {!ready?<p>Checking staff access…</p>:!signedIn?<section className="church-admin-panel"><h2>Administrator sign in</h2><form className="church-event-form" onSubmit={signIn}><label>Email<input required type="email" autoComplete="username" value={login.email} onChange={e=>setLogin({...login,email:e.target.value})}/></label><label>Password<input required type="password" autoComplete="current-password" value={login.password} onChange={e=>setLogin({...login,password:e.target.value})}/></label><button className="salt-button salt-button--dark" disabled={busy}>Sign in</button></form></section>:<>
 <nav className="church-admin-toolbar bulletin-no-print" aria-label="Admin navigation"><Link href="/admin">Dashboard</Link><Link href="/admin/events">Events</Link><Link href="/admin/inquiries">Messages</Link><Link href="/admin/volunteers">Volunteers</Link><button onClick={signOut} disabled={busy}>Sign out</button></nav>
 <div className="bulletin-workspace">
 <aside className="church-admin-panel bulletin-sidebar bulletin-no-print">
  <h2>Saved bulletins</h2><button type="button" className="salt-button salt-button--dark" onClick={newBulletin}>+ New bulletin</button>
  {items.length===0?<p>No saved bulletins yet.</p>:<div className="bulletin-library">{items.map(b=><button key={b.id} type="button" className={current?.id===b.id?"is-active":""} onClick={()=>open(b)}><strong>{b.title}</strong><span>{longDate(b.sunday_date)} · {b.status}</span></button>)}</div>}
 </aside>
 <div className="bulletin-main">
 {!current?<section className="church-admin-panel bulletin-no-print"><h2>Start a Sunday bulletin</h2><p>Choose New bulletin, or open an existing edition from the library. New bulletins begin with editable sample blocks.</p></section>:<>
 <section className="church-admin-panel bulletin-settings bulletin-no-print">
 <div className="bulletin-heading"><h2>Edit bulletin</h2><span>{dirty?"Unsaved changes":"Saved"}</span></div>
 <div className="bulletin-fields"><label>Bulletin title<input maxLength={150} value={current.title} onChange={e=>edit(v=>({...v,title:e.target.value}))}/></label><label>Sunday date<input type="date" value={current.sunday_date} onChange={e=>edit(v=>({...v,sunday_date:e.target.value}))}/></label><label>Print format<select value={current.layout} onChange={e=>edit(v=>({...v,layout:e.target.value as BulletinLayout}))}><option value="folded">Four-panel folded</option><option value="letter">Full-page letter</option></select></label><label>Status<select value={current.status} onChange={e=>edit(v=>({...v,status:e.target.value as BulletinStatus}))}><option value="draft">Draft</option><option value="published">Final / approved</option></select></label></div>
 <div className="bulletin-actions"><button type="button" className="salt-button salt-button--dark" disabled={busy} onClick={()=>void save(current)}>{busy?"Saving…":"Save bulletin"}</button><button type="button" onClick={duplicate}>Duplicate</button><button type="button" disabled={!current.id} onClick={remove}>Delete</button><button type="button" disabled={dirty||!current.id} onClick={()=>window.print()}>Print / Save PDF</button></div>
 {dirty&&<p className="church-form-hint">Save changes before printing. Existing bulletins autosave shortly after editing.</p>}
 </section>
 <section className="church-admin-panel bulletin-blocks bulletin-no-print">
  <h2>Content blocks</h2><p>Drag blocks to reorder, or use the up/down buttons for keyboard access.</p>
  <div className="bulletin-add">{bulletinKinds.map(kind=><button type="button" key={kind} onClick={()=>edit(v=>({...v,blocks:[...v.blocks,createBlock(kind)]}))}>+ {kindLabels[kind]}</button>)}</div>
  {events.length>0&&<label className="bulletin-event-picker">Insert upcoming event<select defaultValue="" onChange={e=>{addEvent(e.target.value);e.target.value="";}}><option value="">Choose event…</option>{events.filter(e=>new Date(e.starts_at)>new Date()).slice(0,100).map(e=><option key={e.id} value={e.id}>{e.title} — {new Date(e.starts_at).toLocaleDateString()}</option>)}</select></label>}
  <div className="bulletin-block-list">{current.blocks.map((block,index)=><div className="bulletin-block-editor" key={block.id} draggable onDragStart={e=>{setDrag(block.id);e.dataTransfer.effectAllowed="move";}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(drag)move(drag,block.id);setDrag(null);}} onDragEnd={()=>setDrag(null)}>
   <div className="bulletin-block-bar"><span aria-hidden="true">⠿</span><strong>{kindLabels[block.kind]}</strong><div><button type="button" aria-label="Move block up" disabled={index===0} onClick={()=>move(block.id,current.blocks[index-1].id)}>↑</button><button type="button" aria-label="Move block down" disabled={index===current.blocks.length-1} onClick={()=>move(block.id,current.blocks[index+1].id)}>↓</button><button type="button" aria-label="Remove block" onClick={()=>edit(v=>({...v,blocks:v.blocks.filter(b=>b.id!==block.id)}))}>Remove</button></div></div>
   {block.kind!=="divider"&&block.kind!=="text"&&<label>{block.kind==="image"?"Caption":block.kind==="heading"?"Heading":"Title"}<input value={block.title} maxLength={180} onChange={e=>update(block.id,{title:e.target.value})}/></label>}
   {["text","event","link"].includes(block.kind)&&<label>{block.kind==="text"?"Paragraph":"Details"}<textarea rows={3} maxLength={3000} value={block.body} onChange={e=>update(block.id,{body:e.target.value})}/></label>}
   {["image","link","event"].includes(block.kind)&&<label>{block.kind==="image"?"Image URL (https://…)":"Web link (optional)"}<input type="url" maxLength={500} placeholder="https://" value={block.url} onChange={e=>update(block.id,{url:e.target.value})}/></label>}
  </div>)}</div>
 </section>
 </>}
 </div></div>
 </>}
 {error&&<p role="alert" className="church-admin-error bulletin-no-print">{error}</p>}{notice&&<p role="status" className="church-admin-notice bulletin-no-print">{notice}</p>}
 {signedIn&&current&&<section className="bulletin-preview-wrap">
 <style media="print">{`@page { size: ${current.layout==="folded"?"11in 8.5in":"8.5in 11in"}; margin: 0; }`}</style>
 <div className="bulletin-preview-toolbar bulletin-no-print"><h2>Print preview</h2><p>Folded: US Letter landscape, duplex flip on short edge. Full page: US Letter portrait. Use Print → Save as PDF to export.</p></div>
 {current.blocks.length>12&&<p className="church-admin-error bulletin-no-print">This bulletin has many blocks. Review the print preview and check for overflow before printing.</p>}
 <BulletinPrint value={current}/>
 </section>}
 </div>;
}

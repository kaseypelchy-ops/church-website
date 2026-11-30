"use client";
import Link from "next/link";
import {MediaPicker} from "@/components/admin/media-picker";
import {FormEvent,useCallback,useEffect,useState} from "react";
import {Announcement,AnnouncementInput,AnnouncementCategory,categories,todayChurchDate,announcementEventDate} from "@/lib/announcements";
const labels:Record<AnnouncementCategory,string>={general:"General",worship:"Worship",ministry:"Ministry",missions:"Missions",community:"Community",volunteers:"Volunteers"};
const fresh=():AnnouncementInput=>({title:"",body:"",category:"general",status:"draft",show_website:false,show_bulletin:true,starts_on:todayChurchDate(),ends_on:null,event_starts_on:null,event_ends_on:null,link_url:"",image_url:""});
async function call(url:string,init?:RequestInit){const r=await fetch(url,{...init,credentials:"same-origin",cache:"no-store"});const v=await r.json().catch(()=>({}));if(!r.ok)throw new Error(v.error||"Request failed");return v;}
export function AnnouncementCenter(){
 const [loaded,setLoaded]=useState(false),[authorized,setAuthorized]=useState(false),[working,setWorking]=useState(false);
 const [login,setLogin]=useState({email:"",password:""}),[records,setRecords]=useState<Announcement[]>([]);
 const [selected,setSelected]=useState<string|null>(null),[editor,setEditor]=useState<AnnouncementInput>(fresh);
 const [filter,setFilter]=useState("all"),[query,setQuery]=useState(""),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const refresh=useCallback(async()=>{const items=await call("/api/admin/announcements") as Announcement[];setRecords(items);setAuthorized(true);},[]);
 useEffect(()=>{let live=true;call("/api/admin/announcements").then((v:Announcement[])=>{if(live){setRecords(v);setAuthorized(true);}}).catch(()=>{if(live)setAuthorized(false);}).finally(()=>{if(live)setLoaded(true);});return()=>{live=false;};},[]);
 async function signIn(e:FormEvent){e.preventDefault();setWorking(true);setError("");try{await call("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(login)});await refresh();setLogin({email:"",password:""});}catch(e){setError(e instanceof Error?e.message:"Sign-in failed");}finally{setWorking(false);}}
 const change=(part:Partial<AnnouncementInput>)=>{setEditor(v=>({...v,...part}));setNotice("");};
 const open=(item:Announcement)=>{setSelected(item.id);setEditor({title:item.title,body:item.body,category:item.category,status:item.status,show_website:item.show_website,show_bulletin:item.show_bulletin,starts_on:item.starts_on,ends_on:item.ends_on,event_starts_on:item.event_starts_on??null,event_ends_on:item.event_ends_on??null,link_url:item.link_url,image_url:item.image_url??""});setError("");setNotice("");};
 const reset=()=>{setSelected(null);setEditor(fresh());setError("");setNotice("");};
 async function save(e:FormEvent){e.preventDefault();setWorking(true);setError("");setNotice("");
  try{const result=await call(selected?"/api/admin/announcements/"+selected:"/api/admin/announcements",{method:selected?"PATCH":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(editor)}) as Announcement;
   setSelected(result.id);await refresh();setNotice("Announcement saved.");}catch(e){setError(e instanceof Error?e.message:"Save failed.");}finally{setWorking(false);}
 }
 async function remove(){if(!selected||!window.confirm("Delete this announcement permanently?"))return;setWorking(true);try{await call("/api/admin/announcements/"+selected,{method:"DELETE"});await refresh();reset();setNotice("Announcement deleted.");}catch(e){setError(e instanceof Error?e.message:"Deletion failed.");}finally{setWorking(false);}}
 const matches=records.filter(r=>(filter==="all"||filter===r.status)&&(r.title+" "+r.body+" "+r.category).toLowerCase().includes(query.toLowerCase())).sort((a,b)=>b.starts_on.localeCompare(a.starts_on));
 const date=todayChurchDate();
 const active=records.filter(r=>r.status==="published"&&r.starts_on<=date&&(!r.ends_on||r.ends_on>=date));
 return <div className="church-admin-wrap announcement-center">
  <div className="church-admin-header"><p className="eyebrow dark">CHURCH OFFICE</p><h1>Announcements Center</h1><p>Write once. Schedule when an announcement appears on the website and in Sunday bulletins.</p></div>
  {!loaded?<p>Checking administrator access…</p>:!authorized?<section className="church-admin-panel"><h2>Administrator sign in</h2><form className="church-event-form" onSubmit={signIn}><label>Email<input type="email" required autoComplete="username" value={login.email} onChange={e=>setLogin({...login,email:e.target.value})}/></label><label>Password<input type="password" required autoComplete="current-password" value={login.password} onChange={e=>setLogin({...login,password:e.target.value})}/></label><button className="salt-button salt-button--dark" disabled={working}>Sign in</button></form></section>:<>
   <nav className="church-admin-toolbar"><Link href="/admin">Dashboard</Link><Link href="/admin/bulletins">Bulletin Studio</Link><Link href="/events">Public events</Link><button onClick={()=>void refresh()} type="button">Refresh</button></nav>
   <div className="church-admin-bulletin-metrics"><div><strong>{records.length}</strong><span>Total announcements</span></div><div><strong>{records.filter(r=>r.status==="draft").length}</strong><span>Drafts</span></div><div><strong>{active.length}</strong><span>Active now</span></div><div><strong>{records.filter(r=>r.status==="published"&&r.starts_on>date).length}</strong><span>Scheduled</span></div></div>
   <div className="announcement-workspace"><aside className="church-admin-panel announcement-list"><div className="church-admin-toolbar"><h2>Announcements</h2><button onClick={reset} type="button">+ New</button></div>
    <label>Search<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search announcements"/></label>
    <label>Status<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All announcements</option><option value="draft">Drafts</option><option value="published">Published and scheduled</option></select></label>
    {matches.length===0?<p>No announcements match.</p>:<div className="announcement-records">{matches.map(r=><button type="button" key={r.id} className={selected===r.id?"is-active":""} onClick={()=>open(r)}><strong>{r.title}</strong><span>{labels[r.category]} · {r.status==="published"?"Approved":"Draft"}</span><small>Visible: {r.starts_on}{r.ends_on?" – "+r.ends_on:" onward"}</small>{r.event_starts_on&&<small>Event: {announcementEventDate(r)}</small>}</button>)}</div>}
   </aside>
   <section className="church-admin-panel announcement-editor"><h2>{selected?"Edit announcement":"Create announcement"}</h2><form className="church-event-form" onSubmit={save}>
    <label>Title<input required maxLength={160} value={editor.title} onChange={e=>change({title:e.target.value})}/></label>
    <label>Announcement text<textarea required rows={6} maxLength={2500} value={editor.body} onChange={e=>change({body:e.target.value})}/></label>
    <div className="announcement-fields"><label>Category<select value={editor.category} onChange={e=>change({category:e.target.value as AnnouncementCategory})}>{categories.map(c=><option key={c} value={c}>{labels[c]}</option>)}</select></label><label>Approval status<select value={editor.status} onChange={e=>change({status:e.target.value as AnnouncementInput["status"]})}><option value="draft">Draft — private</option><option value="published">Approved — eligible to publish</option></select></label>
    <label>Show announcement starting<input required type="date" value={editor.starts_on} onChange={e=>change({starts_on:e.target.value})}/></label>
    <label>Stop showing announcement (optional)<input type="date" value={editor.ends_on??""} min={editor.starts_on} onChange={e=>change({ends_on:e.target.value||null})}/></label></div>
    <fieldset className="announcement-event-dates"><legend>Event dates (optional)</legend><p className="church-form-hint">When does the activity actually happen? These dates are separate from when the announcement is visible.</p><div className="announcement-fields"><label>Event begins<input type="date" value={editor.event_starts_on??""} onChange={e=>change({event_starts_on:e.target.value||null,event_ends_on:e.target.value?editor.event_ends_on:null})}/></label><label>Event ends<input type="date" min={editor.event_starts_on??undefined} value={editor.event_ends_on??""} onChange={e=>change({event_ends_on:e.target.value||null})}/></label></div></fieldset>
    <label>Public destination link (optional)<input type="url" maxLength={500} value={editor.link_url} onChange={e=>change({link_url:e.target.value})} placeholder="https://"/></label>
    <MediaPicker value={editor.image_url} onChoose={url=>change({image_url:url})}/>
    <div className="announcement-destinations"><label><input type="checkbox" checked={editor.show_website} onChange={e=>change({show_website:e.target.checked})}/> Display on website</label><label><input type="checkbox" checked={editor.show_bulletin} onChange={e=>change({show_bulletin:e.target.checked})}/> Available for Sunday bulletins</label></div>
    <p className="church-form-hint">Approved announcements appear on the Events page during the visibility window. The event dates describe the activity and do not delay publication. Eligible announcements must be selected in the Bulletin Studio to appear in a particular Sunday bulletin.</p>
    <div className="bulletin-actions"><button className="salt-button salt-button--dark" type="submit" disabled={working}>{working?"Saving…":"Save announcement"}</button>{selected&&<button type="button" disabled={working} onClick={remove}>Delete</button>}</div>
   </form></section></div>
  </>}
  {error&&<p role="alert" className="church-admin-error">{error}</p>}{notice&&<p role="status" className="church-admin-notice">{notice}</p>}
 </div>;
}

"use client";
import Link from "next/link";
import {useEffect,useState,type FormEvent} from "react";
type Person={id:string;first_name:string;last_name:string;archived:boolean};
type Team={id:string;name:string;category:string;active:boolean};
type Handoff={id:string;participation_id:string;person_id:string;team_id:string;status:"new"|"contacted"|"screening"|"ready"|"closed";follow_up_notes:string;created_at:string;updated_at:string};
const steps=[["new","New — contact needed"],["contacted","Contacted"],["screening","Screening / orientation"],["ready","Ready for approval"],["closed","Closed"]] as const;
async function call<T>(url:string,opts?:RequestInit):Promise<T>{const res=await fetch(url,{...opts,credentials:"same-origin",cache:"no-store"});const body=await res.json().catch(()=>({error:"Invalid response"}));if(!res.ok)throw new Error(body.error||"Unable to complete request");return body as T;}
export function MinistryHandoffDesk({initialPersonId=""}:{initialPersonId?:string}){
 const [people,setPeople]=useState<Person[]>([]),[teams,setTeams]=useState<Team[]>([]),[handoffs,setHandoffs]=useState<Handoff[]>([]);
 const [personId,setPersonId]=useState(initialPersonId),[teamId,setTeamId]=useState(""),[role,setRole]=useState("volunteer"),[note,setNote]=useState("");
 const [teamFilter,setTeamFilter]=useState("all"),[showClosed,setShowClosed]=useState(false),[editingNotes,setEditingNotes]=useState<Record<string,string>>({});
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[success,setSuccess]=useState("");
 async function reload(){const [p,t,h]=await Promise.all([call<Person[]>("/api/admin/people?kind=people"),call<Team[]>("/api/admin/ministries?kind=teams"),call<Handoff[]>("/api/admin/ministry-handoffs")]);setPeople(p);setTeams(t);setHandoffs(h);setEditingNotes(Object.fromEntries(h.map(x=>[x.id,x.follow_up_notes])));}
 useEffect(()=>{const linked=new URLSearchParams(window.location.search).get("person");if(linked&&/^[0-9a-f-]{36}$/i.test(linked))setPersonId(linked);},[]);
 useEffect(()=>{let alive=true;Promise.all([call<Person[]>("/api/admin/people?kind=people"),call<Team[]>("/api/admin/ministries?kind=teams"),call<Handoff[]>("/api/admin/ministry-handoffs")]).then(([p,t,h])=>{if(alive){setPeople(p);setTeams(t);setHandoffs(h);setEditingNotes(Object.fromEntries(h.map(x=>[x.id,x.follow_up_notes])));}}).catch(e=>{if(alive)setError(String(e))}).finally(()=>{if(alive)setLoading(false)});return()=>{alive=false}},[]);
 const name=(id:string)=>{const p=people.find(p=>p.id===id);return p?p.first_name+" "+p.last_name:"Person unavailable"};
 const team=(id:string)=>teams.find(t=>t.id===id)?.name||"Ministry unavailable";
 const existing=handoffs.some(h=>h.person_id===personId&&h.team_id===teamId);
 const visible=handoffs.filter(h=>(teamFilter==="all"||h.team_id===teamFilter)&&(showClosed||h.status!=="closed"));
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;setBusy(true);setError("");setSuccess("");
  try{await call("/api/admin/ministry-handoffs",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({person_id:personId,team_id:teamId,role,note})});await reload();setSuccess("Ministry notification created. The volunteer is Interested, not approved or scheduled.");setTeamId("");setRole("volunteer");setNote("");}
  catch(e){setError(e instanceof Error?e.message:"Could not save volunteer interest.")}finally{setBusy(false)}
 }
 async function update(h:Handoff,status:Handoff["status"]){if(busy)return;setBusy(true);setError("");setSuccess("");
  try{await call("/api/admin/ministry-handoffs?id="+h.id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status,follow_up_notes:editingNotes[h.id]??h.follow_up_notes})});await reload();setSuccess("Ministry handoff updated. Approving someone to serve is a separate process in Volunteer Teams.");}
  catch(e){setError(e instanceof Error?e.message:"Could not update handoff.")}finally{setBusy(false)}
 }
 return <div className="church-admin-wrap church-handoff-desk">
  <header className="church-admin-header"><p className="eyebrow dark">CHURCH OFFICE · VOLUNTEERS</p><h1>Ministry Handoffs</h1><p>Turn welcome-card volunteer interests into follow-ups for the right ministry. Being interested never grants approval to serve.</p></header>
  <div className="church-admin-toolbar"><Link href="/admin/people">← People &amp; Families</Link><Link href="/admin/ministries">Volunteer Teams</Link><Link href="/admin/tasks">Task Center</Link></div>
  {error&&<p className="church-admin-error" role="alert">{error}</p>}{success&&<p className="church-admin-notice" role="status">{success}</p>}
  {loading?<section className="church-admin-panel"><p role="status">Loading volunteer handoffs…</p></section>:<>
  <section className="church-admin-panel" id="new-handoff"><h2>Record volunteer interest</h2><p>After entering or importing the person, select their name and the ministry they are interested in.</p>
   <form className="church-event-form" onSubmit={submit}>
    <label>Person<select required value={personId} onChange={e=>setPersonId(e.target.value)}><option value="">Select an existing person</option>{people.filter(p=>!p.archived).sort((a,b)=>a.last_name.localeCompare(b.last_name)).map(p=><option key={p.id} value={p.id}>{p.first_name} {p.last_name}</option>)}</select></label>
    <label>Ministry<select required value={teamId} onChange={e=>setTeamId(e.target.value)}><option value="">Select a ministry</option>{teams.filter(t=>t.active).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
    <label>Area of interest / role<input required minLength={2} maxLength={60} value={role} onChange={e=>setRole(e.target.value)} placeholder="Welcome team, hospitality, children's helper…"/></label>
    <label>Notes from the welcome card (optional)<textarea maxLength={1200} rows={3} value={note} onChange={e=>setNote(e.target.value)} placeholder="Best time to contact, preferred role… Do not record sensitive information."/></label>
    {existing&&<p role="alert" className="church-admin-error">This person already has a ministry handoff for this team. Review or reopen the existing record instead of creating a duplicate.</p>}
    <button className="salt-button salt-button--dark" type="submit" disabled={busy||existing}>{busy?"Saving…":"Send ministry handoff"}</button>
   </form>
  </section>
  <section className="church-admin-panel"><div className="church-handoff-heading"><div><h2>Ministry notifications</h2><p>Review new volunteers, record outreach, and keep track of orientation or screening needs. These notifications also appear in Task Center.</p></div><button type="button" onClick={()=>void reload().catch(e=>setError(String(e)))}>Refresh</button></div>
   <div className="church-handoff-filters"><label>Ministry<select value={teamFilter} onChange={e=>setTeamFilter(e.target.value)}><option value="all">All ministries</option>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
    <label className="church-handoff-toggle"><input type="checkbox" checked={showClosed} onChange={e=>setShowClosed(e.target.checked)}/> Include closed</label></div>
   {visible.length===0?<p>No handoffs in this view.</p>:<div className="church-admin-bulletin-list">{visible.map(h=><article className="church-admin-bulletin-row church-handoff-row" key={h.id}>
    <div><strong>{name(h.person_id)}</strong><p>{team(h.team_id)} · {steps.find(s=>s[0]===h.status)?.[1]||h.status}</p><small>Received {new Date(h.created_at).toLocaleDateString("en-US",{dateStyle:"medium"})}</small><p><Link href={"/admin/people/"+h.person_id}>View person profile →</Link></p></div>
    <div className="church-handoff-controls"><label>Follow-up notes<textarea maxLength={1200} rows={2} value={editingNotes[h.id]??""} onChange={e=>setEditingNotes(n=>({...n,[h.id]:e.target.value}))}/></label>
     <label>Update progress<select disabled={busy} value={h.status} onChange={e=>void update(h,e.target.value as Handoff["status"])}>{steps.map(s=><option key={s[0]} value={s[0]}>{s[1]}</option>)}</select></label><button type="button" disabled={busy} onClick={()=>void update(h,h.status)}>Save notes</button></div>
   </article>)}</div>}
   <p className="church-form-hint">Only church administrators currently have access. Ministry-specific notification delivery and coordinator permissions must be configured before granting independent team access. For Kid Zone, review required clearances before activating a participant.</p>
  </section></>}
 </div>;
}
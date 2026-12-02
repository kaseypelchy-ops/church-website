"use client";
import Link from "next/link";
import {FormEvent,useCallback,useEffect,useRef,useState} from "react";
type Person={id:string;first_name:string;last_name:string;archived:boolean};
type Team={id:string;name:string;category:string;description:string;active:boolean};
type Member={id:string;team_id:string;person_id:string;team_role:string;status:string};
type Shift={id:string;participation_id:string;starts_at:string;ends_at:string;location:string;status:string};
type Intake={id:string;person_id:string|null;created_at:string;[key:string]:unknown};
async function api(url:string,init?:RequestInit){
 const response=await fetch(url,{...init,cache:"no-store",credentials:"same-origin"});
 const body=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(body.error||"Request failed.");return body;
}
const datetime=(v:string)=>v?new Date(v).toLocaleString("en-US",{dateStyle:"medium",timeStyle:"short"}):"";
export function MinistriesAdmin(){
 const [teams,setTeams]=useState<Team[]>([]),[members,setMembers]=useState<Member[]>([]),[shifts,setShifts]=useState<Shift[]>([]),[people,setPeople]=useState<Person[]>([]),[registrations,setRegistrations]=useState<Intake[]>([]),[volunteers,setVolunteers]=useState<Intake[]>([]);
 const [state,setState]=useState<"loading"|"ready"|"error">("loading"),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [team,setTeam]=useState({name:"",category:"general",description:"",active:true});
 const [member,setMember]=useState({team_id:"",person_id:"",team_role:"volunteer",status:"interested"});
 const [shift,setShift]=useState({participation_id:"",starts_at:"",ends_at:"",location:"",status:"assigned"});
 const [linkPerson,setLinkPerson]=useState<Record<string,string>>({});
 const [assignmentFromInquiry,setAssignmentFromInquiry]=useState<string|null>(null);
 const assignmentSectionRef=useRef<HTMLElement|null>(null);
 const teamSelectRef=useRef<HTMLSelectElement|null>(null);
 const refresh=useCallback(async()=>{
  const [t,m,s,p,links]=await Promise.all([api("/api/admin/ministries?kind=teams"),api("/api/admin/ministries?kind=participation"),api("/api/admin/ministries?kind=shifts"),api("/api/admin/people?kind=people"),api("/api/admin/people/links")]);
  setTeams(t);setMembers(m);setShifts(s);setPeople(p);setRegistrations(links.registrations);setVolunteers(links.volunteers);
 },[]);
 useEffect(()=>{let mounted=true;Promise.all([api("/api/admin/ministries?kind=teams"),api("/api/admin/ministries?kind=participation"),api("/api/admin/ministries?kind=shifts"),api("/api/admin/people?kind=people"),api("/api/admin/people/links")]).then(([t,m,s,p,links])=>{
  if(!mounted)return;setTeams(t);setMembers(m);setShifts(s);setPeople(p);setRegistrations(links.registrations);setVolunteers(links.volunteers);setState("ready");
 }).catch(e=>{if(mounted){setError(e instanceof Error?e.message:"Unable to load ministry records.");setState("error");}});return()=>{mounted=false};},[]);
 const personName=(id:string)=>{const p=people.find(p=>p.id===id);return p?p.first_name+" "+p.last_name:"Unknown person"};
 const teamName=(id:string)=>teams.find(t=>t.id===id)?.name||"Unknown team";
 const memberLabel=(m:Member)=>personName(m.person_id)+" · "+teamName(m.team_id);
 async function submit(event:FormEvent<HTMLFormElement>,kind:"teams"|"participation"|"shifts"){
  event.preventDefault();setError("");setNotice("");setBusy(true);
  const value=kind==="teams"?team:kind==="participation"?member:{...shift,starts_at:new Date(shift.starts_at).toISOString(),ends_at:new Date(shift.ends_at).toISOString()};
  try{
   await api("/api/admin/ministries?kind="+kind,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(value)});
   await refresh();if(kind==="teams")setTeam({name:"",category:"general",description:"",active:true});
   if(kind==="participation"){setMember({team_id:"",person_id:"",team_role:"volunteer",status:"interested"});setAssignmentFromInquiry(null);}
   if(kind==="shifts")setShift({participation_id:"",starts_at:"",ends_at:"",location:"",status:"assigned"});
   setNotice("Saved successfully.");
  }catch(e){setError(e instanceof Error?e.message:"Unable to save.");}finally{setBusy(false)}
 }
 async function update(kind:"participation"|"shifts",id:string,value:Member|Shift){
  setBusy(true);setError("");setNotice("");
  try{await api("/api/admin/ministries?kind="+kind+"&id="+id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(value)});
   await refresh();setNotice("Status updated.");}catch(e){setError(e instanceof Error?e.message:"Unable to update.");}finally{setBusy(false)}
 }
 async function link(source:"registration"|"volunteer",item:Intake){
  const person_id=linkPerson[source+item.id]??item.person_id??"";
  setBusy(true);setError("");setNotice("");
  try{await api("/api/admin/people/links",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({source,id:item.id,person_id:person_id||null})});
   await refresh();setNotice("Directory link updated. No new person record was created.");}
  catch(e){setError(e instanceof Error?e.message:"Unable to link.");}finally{setBusy(false)}
 }
 function prepareMinistryAssignment(item:Intake){
  const personId=item.person_id;
  if(!personId||!people.some(p=>p.id===personId&&!p.archived))return;
  setMember({team_id:"",person_id:personId,team_role:"volunteer",status:"interested"});
  setAssignmentFromInquiry(personId);
  setError("");setNotice("");
  assignmentSectionRef.current?.scrollIntoView({behavior:"smooth",block:"start"});
  teamSelectRef.current?.focus({preventScroll:true});
 }
 const renderIntake=(source:"registration"|"volunteer",items:Intake[])=><div className="church-admin-bulletin-list">{items.slice(0,100).map(item=><div className="church-admin-bulletin-row" key={item.id}>
  <div><strong>{String(item.attendee_name||item.full_name||"Unknown")}</strong><p>{String(item.attendee_email||item.email||"")}</p>
  <small>{source==="volunteer"?"Volunteer inquiry":"Event registration"} · {datetime(item.created_at)}</small></div>
  <div className="church-ministry-intake-controls">
   <label className="church-ministry-person-label">Linked person
    <select aria-label="Linked person" value={linkPerson[source+item.id]??item.person_id??""} onChange={e=>setLinkPerson(v=>({...v,[source+item.id]:e.target.value}))}><option value="">Unlinked</option>
    {people.filter(p=>!p.archived||p.id===item.person_id).map(p=><option key={p.id} value={p.id}>{personName(p.id)}</option>)}</select>
   </label>
   <div className="church-ministry-intake-actions">
    <button type="button" disabled={busy} onClick={()=>link(source,item)}>Save link</button>
    {source==="volunteer"&&(item.person_id&&people.some(p=>p.id===item.person_id&&!p.archived)?<button className="church-ministry-assign-button" type="button" disabled={busy||(linkPerson[source+item.id]!==undefined&&linkPerson[source+item.id]!==item.person_id)} onClick={()=>prepareMinistryAssignment(item)}>Assign to Ministry →</button>:<small>Link to an active person record first to assign a ministry.</small>)}
   </div>
  </div></div>)}
  {items.length===0&&<p>No records yet.</p>}
 </div>;
 return <div className="church-admin-wrap">
 <div className="church-admin-header"><p className="eyebrow dark">SALT &amp; LIGHT CHURCH OFFICE</p><h1>Ministries &amp; Volunteer Scheduling</h1><p>Coordinate adult volunteers and connect existing ministry inquiries to their directory records. No automatic identity matching.</p></div>
 <div className="church-admin-toolbar"><Link href="/admin">← Church administration</Link><Link href="/admin/people">Members &amp; Households</Link><Link href="/admin/volunteer-planner">Monthly Volunteer Planner →</Link></div>
 {state==="loading"?<p role="status">Checking ministry access…</p>:state==="error"?<section className="church-admin-panel"><p role="alert">{error}</p></section>:<>
 <section className="church-admin-panel"><h2>Ministry teams</h2><p>{teams.filter(t=>t.active).length} active teams · {members.filter(m=>m.status==="active").length} active participants · {shifts.filter(s=>s.status==="assigned"||s.status==="confirmed").length} scheduled shifts</p>
 <form className="church-event-form" onSubmit={e=>submit(e,"teams")}><label>Team name<input required minLength={2} maxLength={100} value={team.name} onChange={e=>setTeam({...team,name:e.target.value})}/></label>
 <label>Category<select value={team.category} onChange={e=>setTeam({...team,category:e.target.value})}><option value="general">General ministry</option><option value="hospitality">Hospitality</option><option value="worship">Worship</option><option value="events">Events</option><option value="missions">Missions</option></select></label>
 <label>Description<textarea maxLength={1200} value={team.description} onChange={e=>setTeam({...team,description:e.target.value})}/></label>
 <button className="salt-button salt-button--dark" type="submit" disabled={busy}>Create team</button></form>
 <div className="church-admin-bulletin-list">{teams.map(t=><div key={t.id} className="church-admin-bulletin-row"><div><strong>{t.name}</strong><p>{t.category} · {t.active?"Active":"Inactive"} · {members.filter(m=>m.team_id===t.id).length} people</p><small>{t.description}</small></div></div>)}</div></section>
 <section className="church-admin-panel" ref={assignmentSectionRef} id="ministry-assignment"><h2>Assign people to ministries</h2><p>Select an existing adult directory record. Interest does not constitute approval to serve; confirm eligibility with church leadership before activation.</p>
 {assignmentFromInquiry&&<p role="status">Assigning <strong>{personName(assignmentFromInquiry)}</strong> from a linked volunteer inquiry. Select a ministry team and review the role. Participation starts as Interested and does not grant approval to serve.</p>}
 <form className="church-event-form" onSubmit={e=>submit(e,"participation")}>
 <label>Person<select required value={member.person_id} onChange={e=>setMember({...member,person_id:e.target.value})}><option value="">Select a person</option>{people.filter(p=>!p.archived).map(p=><option key={p.id} value={p.id}>{personName(p.id)}</option>)}</select></label>
 <label>Ministry team<select ref={teamSelectRef} required value={member.team_id} onChange={e=>setMember({...member,team_id:e.target.value})}><option value="">Select a team</option>{teams.filter(t=>t.active).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
 <label>Role<input required minLength={2} maxLength={60} value={member.team_role} onChange={e=>setMember({...member,team_role:e.target.value})}/></label>
 <label>Status<select value={member.status} onChange={e=>setMember({...member,status:e.target.value})}><option value="interested">Interested — not approved</option><option value="active">Active — church approved</option><option value="inactive">Inactive</option></select></label>
 <button className="salt-button salt-button--dark" type="submit" disabled={busy}>Save participation</button></form>
 <div className="church-admin-bulletin-list">{members.map(m=><div key={m.id} className="church-admin-bulletin-row"><div><strong>{memberLabel(m)}</strong><p>{m.team_role} · {m.status}</p></div><label>Update status<select aria-label={"Status for "+memberLabel(m)} disabled={busy} value={m.status} onChange={e=>update("participation",m.id,{...m,status:e.target.value})}><option value="interested">Interested</option><option value="active">Active</option><option value="inactive">Inactive</option></select></label></div>)}</div></section>
 <section className="church-admin-panel"><h2>Volunteer shifts</h2><p>Create a shift for an active ministry participant. Assigned shifts are internal until confirmed by the church.</p>
 <form className="church-event-form" onSubmit={e=>submit(e,"shifts")}>
 <label>Participant<select required value={shift.participation_id} onChange={e=>setShift({...shift,participation_id:e.target.value})}><option value="">Select active participant</option>{members.filter(m=>m.status==="active"&&people.some(p=>p.id===m.person_id&&!p.archived)).map(m=><option key={m.id} value={m.id}>{memberLabel(m)}</option>)}</select></label>
 <label>Start<input type="datetime-local" required value={shift.starts_at} onChange={e=>setShift({...shift,starts_at:e.target.value})}/></label>
 <label>End<input type="datetime-local" required min={shift.starts_at} value={shift.ends_at} onChange={e=>setShift({...shift,ends_at:e.target.value})}/></label>
 <label>Location<input maxLength={120} value={shift.location} onChange={e=>setShift({...shift,location:e.target.value})}/></label>
 <button className="salt-button salt-button--dark" type="submit" disabled={busy}>Create shift</button></form>
 <div className="church-admin-bulletin-list">{shifts.map(s=><div key={s.id} className="church-admin-bulletin-row"><div><strong>{memberLabel(members.find(m=>m.id===s.participation_id)??{id:"",person_id:"",team_id:"",team_role:"",status:""})}</strong><p>{datetime(s.starts_at)} – {datetime(s.ends_at)} · {s.location}</p></div><label>Status<select value={s.status} disabled={busy} onChange={e=>update("shifts",s.id,{...s,status:e.target.value})}><option value="assigned">Assigned</option><option value="confirmed">Confirmed</option><option value="declined">Declined</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select></label></div>)}</div></section>
 <section className="church-admin-panel"><h2>Connect existing intake records</h2><p>Manually review names and emails before linking. No profile is created or merged automatically. Public registration and volunteer forms remain unchanged.</p>
 <h3>Volunteer interests</h3>{renderIntake("volunteer",volunteers)}<h3>Event registrations</h3>{renderIntake("registration",registrations)}</section>
 {error&&<p role="alert" className="church-admin-error">{error}</p>}{notice&&<p role="status">{notice}</p>}
 </>}
 </div>;
}

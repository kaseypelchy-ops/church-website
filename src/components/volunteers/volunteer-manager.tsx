"use client";
import Link from "next/link";
import {FormEvent,useCallback,useEffect,useState} from "react";
import {VolunteerInterest,VolunteerCategory,VolunteerStatus,volunteerCategories,volunteerStatuses,backgroundCheckSelfReports,filterVolunteers} from "@/lib/volunteers";
type StatusFilter=VolunteerStatus|"all";type InterestFilter=VolunteerCategory|"all";
type PersonChoice={id:string;first_name:string;last_name:string;email:string;archived:boolean};
async function json(url:string,init?:RequestInit){
 const response=await fetch(url,{...init,credentials:"same-origin",cache:"no-store"});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error||"Request failed.");
 return data;
}
export function VolunteerManager(){
 const [ready,setReady]=useState(false),[signedIn,setSignedIn]=useState(false);
 const [login,setLogin]=useState({email:"",password:""});
 const [rows,setRows]=useState<VolunteerInterest[]>([]);
 const [people,setPeople]=useState<PersonChoice[]>([]),[selectedPerson,setSelectedPerson]=useState("");
 const [status,setStatus]=useState<StatusFilter>("new"),[interest,setInterest]=useState<InterestFilter>("all"),[search,setSearch]=useState("");
 const [chosen,setChosen]=useState<string|null>(null);
 const [edit,setEdit]=useState({status:"new" as VolunteerStatus,staff_notes:""});
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const refresh=useCallback(async()=>{const data=await json("/api/admin/volunteers") as VolunteerInterest[];setRows(data);setSignedIn(true);return data;},[]);
 useEffect(()=>{if(!signedIn)return;let active=true;void json("/api/admin/people?kind=people").then((data:PersonChoice[])=>{if(active)setPeople(data.filter(p=>!p.archived));}).catch(()=>{});return()=>{active=false}},[signedIn]);
 async function linkVolunteer(){
  if(!chosen||!selectedPerson)return;
  const person=people.find(p=>p.id===selectedPerson);if(!person)return;
  if(!window.confirm("Confirm identity: link this volunteer submission to "+person.first_name+" "+person.last_name+"?"))return;
  setBusy(true);setError("");setNotice("");
  try{await json("/api/admin/people/links",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({source:"volunteer",id:chosen,person_id:selectedPerson})});await refresh();setNotice("Volunteer submission linked to the person record. Screening details will now appear on that profile.");}
  catch(e){setError(e instanceof Error?e.message:"Unable to link volunteer.");}finally{setBusy(false)}
 }
 useEffect(()=>{let mounted=true;json("/api/admin/volunteers").then((data:VolunteerInterest[])=>{if(mounted){setRows(data);setSignedIn(true);}})
 .catch(()=>{if(mounted)setSignedIn(false);}).finally(()=>{if(mounted)setReady(true);});return ()=>{mounted=false;};},[]);
 async function signIn(e:FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setError("");
 try{await json("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(login)});
 await refresh();setLogin({email:"",password:""});}
 catch(e){setError(e instanceof Error?e.message:"Sign in failed.");}finally{setBusy(false);}}
 async function signOut(){setBusy(true);try{await json("/api/admin/logout",{method:"POST"});}catch{}
 setSignedIn(false);setRows([]);setChosen(null);setBusy(false);}
 async function reload(){setBusy(true);setError("");try{await refresh();}catch(e){setError(e instanceof Error?e.message:"Unable to refresh.");}finally{setBusy(false);}}
 async function save(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!chosen)return;setBusy(true);setError("");setNotice("");
 try{await json("/api/admin/volunteers",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:chosen,...edit})});
 const data=await refresh();const selected=data.find(v=>v.id===chosen);if(selected)setEdit({status:selected.status,staff_notes:selected.staff_notes});
 setNotice("Volunteer interest updated.");
 }catch(e){setError(e instanceof Error?e.message:"Unable to save.");}finally{setBusy(false);}}
 const visible=filterVolunteers(rows,search,status,interest);
 const selected=rows.find(v=>v.id===chosen);
 const formatDate=(iso:string)=>new Date(iso).toLocaleString("en-US",{timeZone:"America/New_York",dateStyle:"medium",timeStyle:"short"});
 return <div className="church-admin-wrap">
 <div className="church-admin-header"><p className="eyebrow dark">SALT & LIGHT CHURCH</p><h1>Volunteer interests</h1><p>Review people interested in serving, track follow-up, and keep private notes.</p></div>
 {!ready?<p>Checking administrator access…</p>:!signedIn?
 <section className="church-admin-panel"><h2>Administrator sign in</h2><p>Use your approved church administrator account.</p>
 <form className="church-event-form" onSubmit={signIn}>
 <label>Email<input type="email" required autoComplete="username" value={login.email} onChange={e=>setLogin({...login,email:e.target.value})}/></label>
 <label>Password<input type="password" required autoComplete="current-password" value={login.password} onChange={e=>setLogin({...login,password:e.target.value})}/></label>
 <button type="submit" className="salt-button salt-button--dark" disabled={busy}>{busy?"Signing in…":"Sign in"}</button>
 </form></section>:<>
 <div className="church-admin-toolbar"><Link href="/admin">Dashboard</Link><Link href="/admin/events">Events</Link><Link href="/admin/inquiries">Inquiries</Link><button type="button" disabled={busy} onClick={reload}>Refresh</button><button type="button" disabled={busy} onClick={signOut}>Sign out</button></div>
 <section className="church-admin-panel"><h2>Interest queue ({rows.length})</h2>
 <div className="church-admin-toolbar church-registration-filters" role="group" aria-label="Filter volunteer interests">
 {(["new","contacted","connected","closed","all"] as const).map(v=><button type="button" key={v} aria-pressed={status===v} onClick={()=>setStatus(v)}>{v==="all"?"All":volunteerStatuses[v]} ({v==="all"?rows.length:rows.filter(r=>r.status===v).length})</button>)}
 </div>
 <label className="church-inquiry-search">Search by name, email or notes<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a volunteer"/></label>
 <label className="church-inquiry-search">Ministry area<select value={interest} onChange={e=>setInterest(e.target.value as InterestFilter)}>
 <option value="all">All areas</option>{Object.entries(volunteerCategories).map(([key,label])=><option key={key} value={key}>{label}</option>)}
 </select></label>
 <p className="church-form-hint">Showing {visible.length} of {rows.length} interests.</p>
 {visible.length===0?<p>No volunteer interests match these filters.</p>:<div className="church-admin-events">{visible.map(item=><article className="church-admin-event" key={item.id}>
 <div className="church-inquiry-preview"><strong>{item.full_name}</strong><p>{volunteerCategories[item.interest]}</p><small>{volunteerStatuses[item.status]} · {formatDate(item.created_at)}</small></div>
 <button type="button" aria-expanded={chosen===item.id} onClick={()=>{setChosen(item.id);setSelectedPerson("");setEdit({status:item.status,staff_notes:item.staff_notes});setNotice("");setError("");}}>Open</button>
 </article>)}</div>}
 </section>
 {selected&&<section className="church-admin-panel"><div className="church-admin-toolbar"><h2>{selected.full_name}</h2><button type="button" onClick={()=>setChosen(null)}>Close</button></div>
 <p><strong>Email:</strong> <a href={"mailto:"+selected.email}>{selected.email}</a></p>
 <p><strong>Interested in:</strong> {volunteerCategories[selected.interest]}</p>
 <p><strong>Background screening (self-reported):</strong> {backgroundCheckSelfReports[selected.background_check_self_report]||"Not provided"}</p>
 {selected.person_id?<p><Link href={"/admin/people/"+selected.person_id+"#volunteer-clearances"}>View the linked person&apos;s staff-verified clearances →</Link></p>:<div className="church-admin-panel">
 <h3>Link to a congregation record</h3><p className="church-form-hint">Verify the person&apos;s identity before linking. Similar names and matching emails are suggestions, not proof of identity.</p>
 <label>Select a person<select value={selectedPerson} onChange={e=>setSelectedPerson(e.target.value)}><option value="">Select verified person…</option>
 {people.slice().sort((a,b)=>(a.email===selected.email?-1:0)-(b.email===selected.email?-1:0)).map(p=><option key={p.id} value={p.id}>{p.first_name} {p.last_name} — {p.email||"No email"}</option>)}
 </select></label>
 <button type="button" disabled={!selectedPerson||busy} onClick={()=>void linkVolunteer()}>Link verified identity</button>
 </div>}
 <p><strong>Availability:</strong> {selected.availability||"Not provided"}</p>
 <p className="church-form-hint">Submitted {formatDate(selected.created_at)}</p>
 {selected.message&&<div className="church-inquiry-message">{selected.message}</div>}
 <form className="church-event-form" onSubmit={save}>
 <label>Follow-up status<select value={edit.status} onChange={e=>setEdit({...edit,status:e.target.value as VolunteerStatus})}>
 {Object.entries(volunteerStatuses).map(([key,label])=><option key={key} value={key}>{label}</option>)}
 </select></label>
 <label>Private staff notes<textarea rows={5} maxLength={5000} value={edit.staff_notes} onChange={e=>setEdit({...edit,staff_notes:e.target.value})}/></label>
 <p className="church-form-hint">An expression of interest is not ministry approval or a background-check clearance. No email is sent when you save.</p>
 <button className="salt-button salt-button--dark" type="submit" disabled={busy}>{busy?"Saving…":"Save follow-up"}</button>
 </form></section>}
 </>}
 {error&&<p role="alert" className="church-admin-error">{error}</p>}{notice&&<p role="status" className="church-admin-notice">{notice}</p>}
 </div>;
}

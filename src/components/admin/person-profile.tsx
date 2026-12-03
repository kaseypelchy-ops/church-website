"use client";
import Link from "next/link";
import {useEffect,useState,type FormEvent} from "react";
import {clearanceTypes,clearanceStatuses,effectiveClearanceStatus,type ClearanceRecord,type ClearanceType,type ClearanceStatus,type ClearanceInput} from "@/lib/volunteer-clearances";
import {backgroundCheckSelfReports} from "@/lib/volunteers";
import {PennsylvaniaClearanceGuide} from "@/components/admin/pennsylvania-clearance-guide";
type Person={id:string;first_name:string;last_name:string;email:string;phone:string;person_status:string;household_role:string;household_id:string|null;communication_opt_in:boolean;archived:boolean;created_at:string};
type Household={id:string;name:string;email:string;phone:string;address_line1:string;address_line2:string;city:string;state:string;postal_code:string;active:boolean};
type HouseholdMember={id:string;first_name:string;last_name:string;household_role:string;archived:boolean};
type Participation={id:string;team_id:string;team_role:string;status:string;created_at:string};
type Team={id:string;name:string;category:string};
type Shift={id:string;participation_id:string;starts_at:string;ends_at:string;location:string;status:string};
type Registration={id:string;event_id:string;attendee_name:string;checked_in_at:string|null;created_at:string};
type Event={id:string;title:string;starts_at:string;location:string};
type Volunteer={id:string;interest:string;status:string;background_check_self_report:keyof typeof backgroundCheckSelfReports;created_at:string};
type Profile={person:Person;household:Household|null;householdMembers:HouseholdMember[];participation:Participation[];teams:Team[];shifts:Shift[];registrations:Registration[];events:Event[];volunteers:Volunteer[];clearances:ClearanceRecord[]};
const time=(value:string)=>new Date(value).toLocaleString("en-US",{dateStyle:"medium",timeStyle:"short"});
export function PersonProfile({id}:{id:string}){
 const [profile,setProfile]=useState<Profile|null>(null);
 const [state,setState]=useState<"loading"|"ready"|"error"|"denied">("loading");
 const [message,setMessage]=useState("");
 const [clearanceBusy,setClearanceBusy]=useState(false),[clearanceNotice,setClearanceNotice]=useState(""),[clearanceError,setClearanceError]=useState("");
 const [clearanceForm,setClearanceForm]=useState<Omit<ClearanceInput,"person_id">>({check_type:"general",status:"not_started",submitted_on:null,verified_on:null,expires_on:null,provider:"",external_reference:""});
 useEffect(()=>{
  let active=true;
  fetch("/api/admin/people/profile?id="+encodeURIComponent(id),{cache:"no-store",credentials:"same-origin"}).then(async res=>{
   const data=await res.json();
   if(!active)return;
   if(res.status===401){setState("denied");return;}
   if(!res.ok){setMessage(data.error||"Profile unavailable.");setState("error");return;}
   setProfile(data as Profile);setState("ready");
  }).catch(()=>{if(active){setMessage("Unable to load profile.");setState("error");}});
  return()=>{active=false;};
 },[id]);
 async function saveClearance(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(clearanceBusy)return;setClearanceBusy(true);setClearanceError("");setClearanceNotice("");
  try{const response=await fetch("/api/admin/people/clearances",{method:"PUT",headers:{"Content-Type":"application/json"},credentials:"same-origin",body:JSON.stringify({...clearanceForm,person_id:id})});
   const result=await response.json();if(!response.ok)throw new Error(result.error||"Could not save clearance status.");
   const profileResponse=await fetch("/api/admin/people/profile?id="+encodeURIComponent(id),{credentials:"same-origin",cache:"no-store"});
   if(!profileResponse.ok)throw new Error("Saved, but profile refresh failed. Refresh the page.");
   setProfile(await profileResponse.json() as Profile);setClearanceNotice("Screening record saved to this person.");
  }catch(err){setClearanceError(err instanceof Error?err.message:"Could not save clearance.");}finally{setClearanceBusy(false);}
 }
 const p=profile?.person;
 const teamName=(teamId:string)=>profile?.teams.find(t=>t.id===teamId)?.name||"Ministry team";
 const participation=(participationId:string)=>profile?.participation.find(m=>m.id===participationId);
 const item=(label:string,value:string|boolean|null|undefined)=><p><strong>{label}:</strong> {typeof value==="boolean"?(value?"Yes":"No"):value||"Not provided"}</p>;
 return <div className="church-admin-wrap">
 <header className="church-admin-header"><p className="eyebrow dark">SALT &amp; LIGHT CHURCH OFFICE</p><h1>{p?p.first_name+" "+p.last_name:"Person Profile"}</h1><p>Private directory record and connected church activity.</p></header>
 <div className="church-admin-toolbar"><Link href="/admin/people">← Members &amp; Households</Link><Link href="/admin/ministries">Ministries &amp; Scheduling</Link><Link href={"/admin/ministry-handoffs?person="+encodeURIComponent(id)}>Send ministry handoff →</Link></div>
 {state==="loading"?<section className="church-admin-panel"><p role="status">Loading person profile…</p></section>:
 state==="denied"?<section className="church-admin-panel"><h2>Administrator sign-in required</h2><p>Sign in through Church Administration to see private person details.</p><Link href="/admin">Go to Church Office</Link></section>:
 state==="error"?<section className="church-admin-panel"><h2>Profile unavailable</h2><p role="alert">{message}</p></section>:
 profile&&p?<><section className="church-admin-panel"><h2>Contact &amp; membership</h2>
 {item("Name",p.first_name+" "+p.last_name)}{item("Email",p.email)}{item("Phone",p.phone)}{item("Church relationship",p.person_status)}{item("Household role",p.household_role)}
 {item("Communication consent recorded",p.communication_opt_in)}{item("Archived",p.archived)}
 <p className="church-form-hint">Edit contact details and membership information in Members &amp; Households.</p>
 </section>
 <section className="church-admin-panel"><h2>Household</h2>{profile.household?<div>
 <p><strong>{profile.household.name}</strong></p>{item("Email",profile.household.email)}{item("Phone",profile.household.phone)}
 {item("Address",[profile.household.address_line1,profile.household.address_line2,profile.household.city,profile.household.state,profile.household.postal_code].filter(Boolean).join(", "))}
 <h3>Household people</h3><div className="church-admin-bulletin-list">{profile.householdMembers.map(m=><div className="church-admin-bulletin-row" key={m.id}>
 <div><strong>{m.first_name} {m.last_name}</strong><p>{m.household_role}{m.archived?" · Archived":""}</p></div>
 {m.id!==id&&<Link href={"/admin/people/"+encodeURIComponent(m.id)}>View profile →</Link>}</div>)}</div>
 </div>:<p>Not assigned to a household.</p>}</section>
 <section className="church-admin-panel"><h2>Ministry participation</h2>{profile.participation.length?<div className="church-admin-bulletin-list">{profile.participation.map(m=><div className="church-admin-bulletin-row" key={m.id}>
 <div><strong>{teamName(m.team_id)}</strong><p>{m.team_role} · {m.status}</p></div></div>)}</div>:<p>No ministry participation recorded.</p>}</section>
 <section className="church-admin-panel" id="volunteer-clearances">
 <h2>Background checks &amp; volunteer screening</h2>
 <p className="church-form-hint">Private screening tracker attached to this person. Applicant statements do not count as church verification. Required checks depend on the ministry and applicable policies.</p>
 {profile.clearances.length?<div className="church-admin-bulletin-list">{profile.clearances.map(record=>{
  const today=new Date().toLocaleDateString("en-CA",{timeZone:"America/New_York"});
  const effective=effectiveClearanceStatus(record,today);
  return <div className="church-admin-bulletin-row" key={record.id}><div>
    <strong>{clearanceTypes[record.check_type]}</strong>
    <p>{clearanceStatuses[effective]}{record.expires_on?" · Expires "+record.expires_on:""}</p>
    <small>{record.verified_on?"Verified "+record.verified_on:""}{record.submitted_on?" · Submitted "+record.submitted_on:""}</small>
  </div>
  <button type="button" onClick={()=>{setClearanceNotice("");setClearanceError("");setClearanceForm({check_type:record.check_type,status:record.status,submitted_on:record.submitted_on,verified_on:record.verified_on,expires_on:record.expires_on,provider:record.provider,external_reference:record.external_reference})}}>Edit</button>
  </div>;
 })}</div>:<p>No staff-verified screening records yet.</p>}
 <form id="volunteer-clearance-form" className="church-event-form" onSubmit={saveClearance}>
 <h3>Record or update a clearance</h3>
 <label>Screening type<select value={clearanceForm.check_type} onChange={e=>{const type=e.target.value as ClearanceType;const current=profile.clearances.find(x=>x.check_type===type);setClearanceForm(current?{check_type:current.check_type,status:current.status,submitted_on:current.submitted_on,verified_on:current.verified_on,expires_on:current.expires_on,provider:current.provider,external_reference:current.external_reference}:{check_type:type,status:"not_started",submitted_on:null,verified_on:null,expires_on:null,provider:"",external_reference:""})}}>{Object.entries(clearanceTypes).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
 <label>Staff review status<select value={clearanceForm.status} onChange={e=>setClearanceForm({...clearanceForm,status:e.target.value as ClearanceStatus})}>{Object.entries(clearanceStatuses).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
 <label>Submitted date<input type="date" value={clearanceForm.submitted_on||""} onChange={e=>setClearanceForm({...clearanceForm,submitted_on:e.target.value||null})}/></label>
 <label>Verified date<input type="date" value={clearanceForm.verified_on||""} onChange={e=>setClearanceForm({...clearanceForm,verified_on:e.target.value||null})}/></label>
 <label>Expiration date<input type="date" value={clearanceForm.expires_on||""} onChange={e=>setClearanceForm({...clearanceForm,expires_on:e.target.value||null})}/></label>
 <label>Provider or agency (optional)<input maxLength={120} value={clearanceForm.provider} onChange={e=>setClearanceForm({...clearanceForm,provider:e.target.value})}/></label>
 <label>Safe external tracking reference (optional)<input maxLength={120} value={clearanceForm.external_reference} onChange={e=>setClearanceForm({...clearanceForm,external_reference:e.target.value})}/></label>
 <p className="church-form-hint">Do not store SSNs, government ID numbers, dates of birth, background-check findings or reports here. A Verified status requires a verification date; expiry is checked automatically.</p>
 <button type="submit" className="salt-button salt-button--dark" disabled={clearanceBusy}>{clearanceBusy?"Saving…":"Save clearance record"}</button>
 {clearanceError&&<p role="alert" className="church-admin-error">{clearanceError}</p>}
 {clearanceNotice&&<p role="status" className="church-admin-notice">{clearanceNotice}</p>}
 </form>
 </section>
 <PennsylvaniaClearanceGuide onSelect={(type)=>{
  const current=profile.clearances.find(x=>x.check_type===type);
  setClearanceNotice("");setClearanceError("");
  setClearanceForm(current?{
   check_type:current.check_type,status:current.status,submitted_on:current.submitted_on,
   verified_on:current.verified_on,expires_on:current.expires_on,provider:current.provider,
   external_reference:current.external_reference
  }:{check_type:type,status:"pending_review",submitted_on:null,verified_on:null,expires_on:null,
   provider:type==="child_abuse"?"PA DHS / CWIS":type==="criminal"?"PA State Police / PATCH":type==="fbi"?"PA DHS / IdentoGO":"",
   external_reference:""});
 }} />
 <section className="church-admin-panel"><h2>Volunteer shifts</h2>{profile.shifts.length?<div className="church-admin-bulletin-list">{[...profile.shifts].sort((a,b)=>a.starts_at.localeCompare(b.starts_at)).map(s=><div className="church-admin-bulletin-row" key={s.id}><div>
 <strong>{teamName(participation(s.participation_id)?.team_id||"")}</strong><p>{time(s.starts_at)} to {time(s.ends_at)}</p><small>{s.location||"No location"} · {s.status}</small></div></div>)}</div>:<p>No volunteer shifts recorded.</p>}</section>
 <section className="church-admin-panel"><h2>Event registrations</h2>{profile.registrations.length?<div className="church-admin-bulletin-list">{profile.registrations.map(r=><div className="church-admin-bulletin-row" key={r.id}><div>
 <strong>{profile.events.find(e=>e.id===r.event_id)?.title||"Event"}</strong><p>Registered {time(r.created_at)} · {r.checked_in_at?"Checked in":"Not checked in"}</p></div></div>)}</div>:<p>No linked event registrations. Existing intake records must be linked manually.</p>}</section>
 <section className="church-admin-panel"><h2>Volunteer inquiries</h2>{profile.volunteers.length?<div className="church-admin-bulletin-list">{profile.volunteers.map(v=><div className="church-admin-bulletin-row" key={v.id}><div>
 <strong>{v.interest}</strong><p>{v.status} · Submitted {time(v.created_at)}</p><small>Self-reported screening: {backgroundCheckSelfReports[v.background_check_self_report]||"Not provided"} (not verified)</small></div></div>)}</div>:<p>No linked volunteer inquiries.</p>}
 <p className="church-form-hint">Link inquiries and registrations from Ministries &amp; Scheduling after verifying identity.</p></section>
 <section className="church-admin-panel"><p className="church-form-hint">Giving data, personal pastoral notes, and children&apos;s records are not included in this profile.</p></section>
 </>:null}
 </div>;
}

"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
type Person={id:string;first_name:string;last_name:string;email:string;phone:string;person_status:string;household_role:string;household_id:string|null;communication_opt_in:boolean;archived:boolean;created_at:string};
type Household={id:string;name:string;email:string;phone:string;address_line1:string;address_line2:string;city:string;state:string;postal_code:string;active:boolean};
type HouseholdMember={id:string;first_name:string;last_name:string;household_role:string;archived:boolean};
type Participation={id:string;team_id:string;team_role:string;status:string;created_at:string};
type Team={id:string;name:string;category:string};
type Shift={id:string;participation_id:string;starts_at:string;ends_at:string;location:string;status:string};
type Registration={id:string;event_id:string;attendee_name:string;checked_in_at:string|null;created_at:string};
type Event={id:string;title:string;starts_at:string;location:string};
type Volunteer={id:string;interest:string;status:string;created_at:string};
type Profile={person:Person;household:Household|null;householdMembers:HouseholdMember[];participation:Participation[];teams:Team[];shifts:Shift[];registrations:Registration[];events:Event[];volunteers:Volunteer[]};
const time=(value:string)=>new Date(value).toLocaleString("en-US",{dateStyle:"medium",timeStyle:"short"});
export function PersonProfile({id}:{id:string}){
 const [profile,setProfile]=useState<Profile|null>(null);
 const [state,setState]=useState<"loading"|"ready"|"error"|"denied">("loading");
 const [message,setMessage]=useState("");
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
 const p=profile?.person;
 const teamName=(teamId:string)=>profile?.teams.find(t=>t.id===teamId)?.name||"Ministry team";
 const participation=(participationId:string)=>profile?.participation.find(m=>m.id===participationId);
 const item=(label:string,value:string|boolean|null|undefined)=><p><strong>{label}:</strong> {typeof value==="boolean"?(value?"Yes":"No"):value||"Not provided"}</p>;
 return <div className="church-admin-wrap">
 <header className="church-admin-header"><p className="eyebrow dark">SALT &amp; LIGHT CHURCH OFFICE</p><h1>{p?p.first_name+" "+p.last_name:"Person Profile"}</h1><p>Private directory record and connected church activity.</p></header>
 <div className="church-admin-toolbar"><Link href="/admin/people">← Members &amp; Households</Link><Link href="/admin/ministries">Ministries &amp; Scheduling</Link></div>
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
 <section className="church-admin-panel"><h2>Volunteer shifts</h2>{profile.shifts.length?<div className="church-admin-bulletin-list">{[...profile.shifts].sort((a,b)=>a.starts_at.localeCompare(b.starts_at)).map(s=><div className="church-admin-bulletin-row" key={s.id}><div>
 <strong>{teamName(participation(s.participation_id)?.team_id||"")}</strong><p>{time(s.starts_at)} to {time(s.ends_at)}</p><small>{s.location||"No location"} · {s.status}</small></div></div>)}</div>:<p>No volunteer shifts recorded.</p>}</section>
 <section className="church-admin-panel"><h2>Event registrations</h2>{profile.registrations.length?<div className="church-admin-bulletin-list">{profile.registrations.map(r=><div className="church-admin-bulletin-row" key={r.id}><div>
 <strong>{profile.events.find(e=>e.id===r.event_id)?.title||"Event"}</strong><p>Registered {time(r.created_at)} · {r.checked_in_at?"Checked in":"Not checked in"}</p></div></div>)}</div>:<p>No linked event registrations. Existing intake records must be linked manually.</p>}</section>
 <section className="church-admin-panel"><h2>Volunteer inquiries</h2>{profile.volunteers.length?<div className="church-admin-bulletin-list">{profile.volunteers.map(v=><div className="church-admin-bulletin-row" key={v.id}><div>
 <strong>{v.interest}</strong><p>{v.status} · Submitted {time(v.created_at)}</p></div></div>)}</div>:<p>No linked volunteer inquiries.</p>}
 <p className="church-form-hint">Link inquiries and registrations from Ministries &amp; Scheduling after verifying identity.</p></section>
 <section className="church-admin-panel"><p className="church-form-hint">Giving data, personal pastoral notes, and children&apos;s records are not included in this profile.</p></section>
 </>:null}
 </div>;
}

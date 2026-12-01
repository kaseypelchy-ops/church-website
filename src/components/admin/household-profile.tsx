"use client";
import Link from "next/link";
import {FormEvent,useCallback,useEffect,useState} from "react";
type Household={id:string;name:string;email:string;phone:string;address_line1:string;address_line2:string;city:string;state:string;postal_code:string;active:boolean};
type Person={id:string;household_id:string|null;first_name:string;last_name:string;email:string;phone:string;person_status:"visitor"|"regular"|"member"|"inactive";household_role:"primary"|"spouse"|"member"|"other";communication_opt_in:boolean;archived:boolean};
type MemberData=Omit<Person,"id">;
const blankPerson:MemberData={household_id:null,first_name:"",last_name:"",email:"",phone:"",person_status:"visitor",household_role:"other",communication_opt_in:false,archived:false};
const formatError=(reason:unknown)=>reason instanceof Error?reason.message:"Unable to complete request.";
async function api(url:string,init?:RequestInit){
 const response=await fetch(url,{...init,cache:"no-store",credentials:"same-origin"});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error||"Unable to process request.");
 return data;
}
export function HouseholdProfile({id}:{id:string}){
 const [household,setHousehold]=useState<Household|null>(null),[members,setMembers]=useState<Person[]>([]),[directory,setDirectory]=useState<Person[]>([]);
 const [editing,setEditing]=useState(false),[details,setDetails]=useState<Omit<Household,"id">|null>(null);
 const [person,setPerson]=useState<MemberData>({...blankPerson}),[selected,setSelected]=useState("");
 const [status,setStatus]=useState<"loading"|"ready"|"denied"|"error">("loading");
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");
 const reload=useCallback(async()=>{
  const [result,all]=await Promise.all([api("/api/admin/people/household?id="+encodeURIComponent(id)),api("/api/admin/people?kind=people")]);
  setHousehold(result.household);setDetails(((h:Household)=>{const {id:recordId,...data}=h;void recordId;return data})(result.household));
  setMembers(result.members);setDirectory(all);return result.household as Household;
 },[id]);
 useEffect(()=>{let mounted=true;Promise.all([api("/api/admin/people/household?id="+encodeURIComponent(id)),api("/api/admin/people?kind=people")]).then(([result,all])=>{
  if(!mounted)return;setHousehold(result.household);const {id:recordId,...details}=result.household as Household;void recordId;setDetails(details);setMembers(result.members);setDirectory(all);setStatus("ready");
 }).catch(reason=>{if(!mounted)return;setError(formatError(reason));setStatus(formatError(reason).includes("sign-in")?"denied":"error")});return()=>{mounted=false};},[id]);
 const saveHousehold=async(e:FormEvent<HTMLFormElement>)=>{
  e.preventDefault();if(!details)return;setBusy(true);setError("");setMessage("");
  try{await api("/api/admin/people?kind=households&id="+encodeURIComponent(id),{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(details)});await reload();setEditing(false);setMessage("Household updated.");}
  catch(reason){setError(formatError(reason))}finally{setBusy(false)}
 };
 const patchPerson=async(p:Person,update:Partial<MemberData>)=>{
  setBusy(true);setError("");setMessage("");
  try{
   const {id:personId,...original}=p;
   await api("/api/admin/people?kind=people&id="+encodeURIComponent(personId),{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({...original,...update})});
   await reload();setMessage("Household membership updated.");
  }catch(reason){setError(formatError(reason))}finally{setBusy(false)}
 };
 const addPerson=async(e:FormEvent<HTMLFormElement>)=>{
  e.preventDefault();setBusy(true);setError("");setMessage("");
  try{
   await api("/api/admin/people?kind=people",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...person,household_id:id})});
   await reload();setPerson({...blankPerson});setMessage("Adult added to household.");
  }catch(reason){setError(formatError(reason))}finally{setBusy(false)}
 };
 const addExisting=async()=>{
  const p=directory.find(p=>p.id===selected);if(!p)return;
  if(p.household_id&&!window.confirm("This person belongs to another household. Move the person to this household?"))return;
  await patchPerson(p,{household_id:id});setSelected("");
 };
 const remove=async(p:Person)=>{
  if(!window.confirm("Remove "+p.first_name+" "+p.last_name+" from this household? Their person record and connected history will be kept."))return;
  await patchPerson(p,{household_id:null,household_role:"other"});
 };
 const assignPrimary=async(p:Person)=>{
  const other=members.find(m=>m.household_role==="primary"&&m.id!==p.id&&!m.archived);
  if(other){setError("Another active primary contact exists. Change that person's role before selecting a new primary contact.");return;}
  await patchPerson(p,{household_role:"primary"});
 };
 return <div className="church-admin-wrap">
  <header className="church-admin-header"><p className="eyebrow dark">SALT &amp; LIGHT CHURCH OFFICE</p><h1>{household?.name||"Household Profile"}</h1>
   <p>Private family contact details and adult household members. Nothing here is published to the church website.</p></header>
  <div className="church-admin-toolbar"><Link href="/admin/people">← Members &amp; Households</Link><Link href="/admin">Church administration</Link></div>
  {status==="loading"?<section className="church-admin-panel"><p role="status">Loading household…</p></section>:
  status==="denied"?<section className="church-admin-panel"><h2>Administrator sign-in required</h2><Link href="/admin">Sign in through Church Administration</Link></section>:
  status==="error"?<section className="church-admin-panel"><p role="alert">{error}</p></section>:household&&details?<>
  <section className="church-admin-panel"><div className="church-admin-toolbar"><h2>Household information</h2><button type="button" disabled={busy} onClick={()=>setEditing(v=>!v)}>{editing?"Cancel changes":"Edit details"}</button></div>
  {!editing?<div><p><strong>{household.name}</strong> · {household.active?"Active":"Inactive"}</p>
   <p>Email: {household.email||"Not provided"} · Phone: {household.phone||"Not provided"}</p>
   <p>Address: {[household.address_line1,household.address_line2,household.city,household.state,household.postal_code].filter(Boolean).join(", ")||"Not provided"}</p></div>:
   <form className="church-event-form" onSubmit={saveHousehold}>
   <label>Household name<input required minLength={2} maxLength={120} value={details.name} onChange={e=>setDetails({...details,name:e.target.value})}/></label>
   <label>Shared email<input type="email" maxLength={254} value={details.email} onChange={e=>setDetails({...details,email:e.target.value})}/></label>
   <label>Shared phone<input maxLength={40} value={details.phone} onChange={e=>setDetails({...details,phone:e.target.value})}/></label>
   <label>Address line 1<input maxLength={180} value={details.address_line1} onChange={e=>setDetails({...details,address_line1:e.target.value})}/></label>
   <label>Address line 2<input maxLength={180} value={details.address_line2} onChange={e=>setDetails({...details,address_line2:e.target.value})}/></label>
   <label>City<input maxLength={100} value={details.city} onChange={e=>setDetails({...details,city:e.target.value})}/></label>
   <label>State<input maxLength={80} value={details.state} onChange={e=>setDetails({...details,state:e.target.value})}/></label>
   <label>ZIP<input maxLength={20} value={details.postal_code} onChange={e=>setDetails({...details,postal_code:e.target.value})}/></label>
   <label><input type="checkbox" checked={details.active} onChange={e=>setDetails({...details,active:e.target.checked})}/> Active household</label>
   <button className="salt-button salt-button--dark" disabled={busy} type="submit">{busy?"Saving…":"Save household"}</button></form>}
  </section>
  <section className="church-admin-panel"><h2>Household members</h2><p>{members.filter(p=>!p.archived).length} active adults assigned</p>
   {members.length===0?<p>No adults assigned yet.</p>:<div className="church-admin-bulletin-list">{members.map(p=><article className="church-admin-bulletin-row" key={p.id}>
    <div><strong>{p.first_name} {p.last_name}</strong><p>{p.household_role} · {p.person_status}{p.archived?" · Archived":""}</p><small>{[p.email,p.phone].filter(Boolean).join(" · ")||"No contact details"}</small></div>
    <div><Link href={"/admin/people/"+encodeURIComponent(p.id)}>Person profile →</Link>
    <label>Household role<select disabled={busy} aria-label={"Household role for "+p.first_name} value={p.household_role}
      onChange={e=>{const role=e.target.value as Person["household_role"];if(role==="primary")void assignPrimary(p);else void patchPerson(p,{household_role:role})}}>
      <option value="primary">Primary contact</option><option value="spouse">Spouse</option><option value="member">Member</option><option value="other">Other</option></select></label>
    <button disabled={busy} type="button" onClick={()=>remove(p)}>Remove from household</button></div>
   </article>)}</div>}
   <p className="church-form-hint">Removing someone from a household does not delete their directory record, event registrations, or ministry history.</p>
  </section>
  <section className="church-admin-panel"><h2>Add an existing adult</h2>
   <p>Choose someone not assigned to this household. Moving someone from another household requires confirmation.</p>
   <div className="church-admin-toolbar"><label>Person<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Choose a person</option>
    {directory.filter(p=>p.household_id!==id&&!p.archived).map(p=><option value={p.id} key={p.id}>{p.first_name} {p.last_name}{p.household_id?" (other household)":""}</option>)}</select></label>
    <button type="button" disabled={busy||!selected} onClick={addExisting}>Add to household</button></div>
  </section>
  <section className="church-admin-panel"><h2>Create and add an adult</h2>
   <form className="church-event-form" onSubmit={addPerson}>
    <label>First name<input required maxLength={80} value={person.first_name} onChange={e=>setPerson({...person,first_name:e.target.value})}/></label>
    <label>Last name<input required maxLength={80} value={person.last_name} onChange={e=>setPerson({...person,last_name:e.target.value})}/></label>
    <label>Email<input type="email" maxLength={254} value={person.email} onChange={e=>setPerson({...person,email:e.target.value})}/></label>
    <label>Phone<input maxLength={40} value={person.phone} onChange={e=>setPerson({...person,phone:e.target.value})}/></label>
    <label>Church relationship<select value={person.person_status} onChange={e=>setPerson({...person,person_status:e.target.value as Person["person_status"]})}>
      <option value="visitor">Visitor</option><option value="regular">Regular attendee</option><option value="member">Member</option><option value="inactive">Inactive</option></select></label>
    <label>Household role<select value={person.household_role} onChange={e=>setPerson({...person,household_role:e.target.value as Person["household_role"]})}>
      <option value="other">Other</option><option value="member">Household member</option><option value="spouse">Spouse</option><option value="primary" disabled={members.some(p=>p.household_role==="primary"&&!p.archived)}>Primary contact</option></select></label>
    <label><input type="checkbox" checked={person.communication_opt_in} onChange={e=>setPerson({...person,communication_opt_in:e.target.checked})}/> Explicit communication consent recorded</label>
    <button className="salt-button salt-button--dark" type="submit" disabled={busy}>{busy?"Saving…":"Add adult to household"}</button>
   </form>
  </section>
  {message&&<p role="status">{message}</p>}{error&&<p className="church-admin-error" role="alert">{error}</p>}
  <section className="church-admin-panel"><p className="church-form-hint">The household directory is for adult people records. Children&apos;s personal records, pastoral counseling information, and giving records are not collected here.</p></section>
  </>:null}
 </div>;
}

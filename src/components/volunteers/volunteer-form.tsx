"use client";
import {FormEvent,useState} from "react";
import {volunteerCategories,VolunteerCategory,backgroundCheckSelfReports} from "@/lib/volunteers";
const empty={full_name:"",email:"",interest:"" as VolunteerCategory|"",availability:"",message:"",background_check_self_report:"not_provided",website:""};
export function VolunteerForm(){
 const [form,setForm]=useState(empty);const [busy,setBusy]=useState(false);
 const [success,setSuccess]=useState(false);const [error,setError]=useState("");
 async function submit(event:FormEvent<HTMLFormElement>){
 event.preventDefault();if(busy)return;setBusy(true);setError("");
 try{
 const response=await fetch("/api/volunteer-interest",{method:"POST",headers:{"Content-Type":"application/json"},
 body:JSON.stringify(form),credentials:"same-origin",cache:"no-store"});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(result.error||"Unable to submit.");
 setSuccess(true);setForm(empty);
 }catch(reason){setError(reason instanceof Error?reason.message:"Unable to submit.");}
 finally{setBusy(false);}
 }
 if(success)return <div className="church-admin-notice" role="status">
 <strong>Thank you for your interest.</strong><p>Church leadership can review your details and follow up. This is an expression of interest, not an assigned volunteer position.</p>
 <button type="button" onClick={()=>setSuccess(false)}>Submit another interest</button></div>;
 return <form className="church-form involvement-form" onSubmit={submit}>
 <div className="form-row">
 <label>Full name<input required minLength={2} maxLength={120} autoComplete="name" value={form.full_name} onChange={e=>setForm({...form,full_name:e.target.value})}/></label>
 <label>Email address<input required type="email" maxLength={254} autoComplete="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label>
 </div>
 <label>Where would you like to help?
 <select required value={form.interest} onChange={e=>setForm({...form,interest:e.target.value as VolunteerCategory})}>
 <option value="">Select an area</option>{Object.entries(volunteerCategories).map(([key,label])=><option value={key} key={key}>{label}</option>)}
 </select></label>
 <label>Availability (optional)<input maxLength={250} placeholder="For example, Sunday mornings or weekday evenings" value={form.availability} onChange={e=>setForm({...form,availability:e.target.value})}/></label>
 <label>Anything else you would like us to know? (optional)
 <textarea rows={4} maxLength={2000} value={form.message} onChange={e=>setForm({...form,message:e.target.value})}/></label>
 <label>Background screening progress (optional)
 <select value={form.background_check_self_report} onChange={e=>setForm({...form,background_check_self_report:e.target.value})}>
 {Object.entries(backgroundCheckSelfReports).map(([value,label])=><option key={value} value={value}>{label}</option>)}
 </select></label>
 <p className="church-form-hint">This is only your self-reported progress. Church staff will independently confirm required background checks. Do not enter social security numbers, birth dates, investigation details, or upload documents here.</p>
 <div className="church-honeypot" aria-hidden="true"><label>Website<input tabIndex={-1} autoComplete="off" value={form.website} onChange={e=>setForm({...form,website:e.target.value})}/></label></div>
 <p className="church-form-hint">Your information is saved privately for church leaders. No email is sent automatically. Serving in certain ministries may require additional screening and approval.</p>
 {error&&<p className="church-admin-error" role="alert">{error}</p>}
 <button type="submit" disabled={busy} className="salt-button salt-button--dark">{busy?"Submitting…":"Share my interest"}</button>
 </form>;
}

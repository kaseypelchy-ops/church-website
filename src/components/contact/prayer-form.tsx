"use client";
import {useState,type FormEvent} from "react";
import {sharingLabels} from "@/lib/pastoral-care";
const blank={full_name:"",email:"",message:"",sharing_preference:"pastor",website:""};
export function PrayerForm(){
 const [values,setValues]=useState(blank),[busy,setBusy]=useState(false),[error,setError]=useState(""),[sent,setSent]=useState(false);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy)return;setBusy(true);setError("");
  try{
   const res=await fetch("/api/prayer",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(values),cache:"no-store"});
   const data=await res.json().catch(()=>({})); if(!res.ok)throw Error(data.error||"Unable to send request.");
   setSent(true);setValues(blank);
  }catch(e){setError(e instanceof Error?e.message:"Unable to send request.");}finally{setBusy(false);}
 }
 if(sent)return <div className="church-admin-notice" role="status"><strong>Your prayer request has been received.</strong><p>It will be reviewed by authorized pastoral staff.</p><button className="salt-button salt-button--outline" onClick={()=>setSent(false)}>Send another request</button></div>;
 return <form className="church-form" onSubmit={submit}>
  <div className="form-row"><label>Name (optional)<input maxLength={120} autoComplete="name" value={values.full_name} onChange={e=>setValues({...values,full_name:e.target.value})}/></label><label>Email (optional)<input type="email" maxLength={254} autoComplete="email" value={values.email} onChange={e=>setValues({...values,email:e.target.value})}/></label></div>
  <label>Prayer request<textarea required maxLength={5000} rows={5} value={values.message} onChange={e=>setValues({...values,message:e.target.value})}/></label>
  <label>Sharing preference<select value={values.sharing_preference} onChange={e=>setValues({...values,sharing_preference:e.target.value})}>{Object.entries(sharingLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
  <div className="church-honeypot" aria-hidden="true"><label>Website<input tabIndex={-1} autoComplete="off" value={values.website} onChange={e=>setValues({...values,website:e.target.value})}/></label></div>
  <p className="church-form-hint">Requests are initially visible only to authorized pastors. Your sharing preference does not publish your request. Avoid including unnecessary sensitive details. This form is not monitored for emergencies.</p>
  {error&&<p role="alert" className="church-admin-error">{error}</p>}
  <button className="salt-button salt-button--dark" disabled={busy} type="submit">{busy?"Sending…":"Send prayer request"}</button>
 </form>;
}

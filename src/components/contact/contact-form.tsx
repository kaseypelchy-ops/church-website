"use client";
import { FormEvent, useState } from "react";
const blank = { full_name: "", email: "", subject: "", message: "", website: "" };
export function ContactForm() {
 const [values, setValues] = useState(blank);
 const [busy, setBusy] = useState(false);
 const [success, setSuccess] = useState(false);
 const [error, setError] = useState("");
 async function submit(event: FormEvent<HTMLFormElement>) {
  event.preventDefault(); if (busy) return;
  setBusy(true); setError("");
  try {
   const response = await fetch("/api/contact", { method: "POST", credentials: "same-origin", cache: "no-store",
    headers: { "Content-Type": "application/json" }, body: JSON.stringify(values) });
   const result = await response.json().catch(() => ({}));
   if (!response.ok) throw new Error(result.error || "Unable to submit your message.");
   setSuccess(true); setValues(blank);
  } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to submit your message."); }
  finally { setBusy(false); }
 }
 if (success) return <div className="church-admin-notice" role="status">
  <strong>Thank you. Your message has been received.</strong>
  <p>Church staff can review it in their private inbox. No email confirmation will be sent.</p>
  <button type="button" className="salt-button salt-button--outline" onClick={() => setSuccess(false)}>Send another message</button>
 </div>;
 return <form className="church-form" onSubmit={submit}>
  <div className="form-row">
   <label>Full name<input required autoComplete="name" minLength={2} maxLength={120} value={values.full_name} onChange={e=>setValues({...values,full_name:e.target.value})}/></label>
   <label>Email address<input required type="email" autoComplete="email" maxLength={254} value={values.email} onChange={e=>setValues({...values,email:e.target.value})}/></label>
  </div>
  <label>Subject<input required minLength={2} maxLength={160} value={values.subject} onChange={e=>setValues({...values,subject:e.target.value})}/></label>
  <label>Message<textarea required minLength={10} maxLength={5000} rows={7} value={values.message} onChange={e=>setValues({...values,message:e.target.value})}/></label>
  <div className="church-honeypot" aria-hidden="true"><label>Website<input tabIndex={-1} autoComplete="off" value={values.website} onChange={e=>setValues({...values,website:e.target.value})}/></label></div>
  <p className="church-form-hint">Your message and contact details will be saved for authorized church staff to review. This form does not send an email or subscribe you to a mailing list.</p>
  {error && <p role="alert" className="church-admin-error">{error}</p>}
  <button className="salt-button salt-button--dark" type="submit" disabled={busy}>{busy?"Sending…":"Send message"}</button>
 </form>;
}

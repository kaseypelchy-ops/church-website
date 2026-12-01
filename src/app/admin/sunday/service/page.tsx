"use client";
import Link from "next/link";
import {FormEvent,useEffect,useState} from "react";
import {defaultService,SundayService,SundayServiceInput} from "@/lib/sunday-services";
import {longDate,nextSunday} from "@/lib/bulletins";
import "./page.css";

const starter=(date:string)=>defaultService(date);
export default function ServiceDetailsPage(){
 const [date,setDate]=useState(nextSunday());
 const [data,setData]=useState<SundayServiceInput>(()=>starter(nextSunday()));
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false);
 const [dirty,setDirty]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState("");
 useEffect(()=>{const value=new URLSearchParams(window.location.search).get("date");if(value&&/^\d{4}-\d{2}-\d{2}$/.test(value))void Promise.resolve().then(()=>setDate(value));},[]);
 useEffect(()=>{let active=true;
  async function load(){try{const response=await fetch("/api/admin/sunday-services?date="+encodeURIComponent(date),{credentials:"same-origin",cache:"no-store"});const rows:SundayService[]|{error?:string}=await response.json().catch(()=>({}));if(!response.ok)throw new Error(Array.isArray(rows)?"Unable to load service details.":rows.error||"Unable to load service details.");if(active){setData(Array.isArray(rows)&&rows[0]?rows[0]:starter(date));setDirty(false);setError("");setNotice("");}}
   catch(reason){if(active)setError(reason instanceof Error?reason.message:"Unable to load service details.");}finally{if(active)setLoading(false);}}
  void load();return()=>{active=false;};
 },[date]);
 function update<K extends keyof SundayServiceInput>(key:K,value:SundayServiceInput[K]){setData(prev=>({...prev,[key]:value}));setDirty(true);setNotice("");}
 function changeDate(next:string){if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(next))return;if(dirty&&!window.confirm("Leave this Sunday without saving your changes?"))return;setLoading(true);setDate(next);}
 function addOrderItem(){update("order_of_service",[...data.order_of_service,{id:crypto.randomUUID(),label:"New service item",notes:""}]);}
 function moveItem(index:number,amount:number){const to=index+amount;if(to<0||to>=data.order_of_service.length)return;const items=[...data.order_of_service];[items[index],items[to]]=[items[to],items[index]];update("order_of_service",items);}
 function updateItem(id:string,key:"label"|"notes",value:string){update("order_of_service",data.order_of_service.map(item=>item.id===id?{...item,[key]:value}:item));}
 async function save(e:FormEvent<HTMLFormElement>){e.preventDefault();setSaving(true);setError("");setNotice("");
  try{const response=await fetch("/api/admin/sunday-services",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});const body:SundayService|{error?:string}=await response.json().catch(()=>({}));if(!response.ok)throw new Error("error" in body?body.error||"Unable to save service.":"Unable to save service.");setDirty(false);setNotice("Service details saved. Use the Bulletin Editor to insert or refresh this Sunday's service content.");}
  catch(reason){setError(reason instanceof Error?reason.message:"Unable to save service.");}finally{setSaving(false);}
 }
 const fields:[keyof SundayServiceInput,string,number][]=[["sermon_title","Sermon title",180],["sermon_series","Sermon series (optional)",150],["speaker","Pastor / speaker",150],["scripture","Scripture passage(s)",400]];
 return <main className="church-admin-page service-workspace">
  <header className="service-workspace-heading"><div><p className="service-kicker">SUNDAY PUBLISHING / SERVICE DETAILS</p><h1>Sermon &amp; Service Details</h1><p>Plan Sunday worship once. The Bulletin Editor can import these details without recreating them.</p></div><Link className="service-back" href={"/admin/sunday?date="+encodeURIComponent(date)}>← Sunday Publishing Center</Link></header>
  <form onSubmit={save}>
   <section className="service-card service-date-card"><div><label htmlFor="service-date">Sunday service date</label><input id="service-date" type="date" value={date} onChange={e=>changeDate(e.target.value)} required/></div><div><span className="service-small-label">Current selection</span><strong>{longDate(date)}</strong><span className="service-muted">{dirty?"Unsaved changes":"Service planning workspace"}</span></div><button className="service-save" type="submit" disabled={saving||loading}>{saving?"Saving…":"Save service details"}</button></section>
   {error&&<p role="alert" className="service-message service-message-error">{error}</p>}{notice&&<p role="status" className="service-message">{notice}</p>}
   {loading?<section className="service-card" role="status">Loading saved service details…</section>:
   <div className="service-workspace-grid">
    <div className="service-main-column">
     <section className="service-card"><div className="service-section-heading"><div><p className="service-kicker">01 / SERMON</p><h2>Sermon information</h2><p>Use these fields as the source for Sunday sermon details.</p></div></div>
      <div className="service-form-grid">
       {fields.map(([key,label,max])=><label key={key}>{label}<input value={data[key] as string} maxLength={max} onChange={e=>update(key,e.target.value)}/></label>)}
       <label>Service time<input maxLength={60} value={data.service_time} onChange={e=>update("service_time",e.target.value)}/></label>
      </div>
      <label className="service-field">Sermon summary / description<textarea rows={5} maxLength={5000} value={data.summary} onChange={e=>update("summary",e.target.value)} placeholder="A short overview of the sermon…"/></label>
      <label className="service-field">Service notes (staff only)<textarea rows={3} maxLength={5000} value={data.service_notes} onChange={e=>update("service_notes",e.target.value)} placeholder="Notes for the worship team or office…"/></label>
     </section>
     <section className="service-card"><div className="service-section-heading"><div><p className="service-kicker">02 / WORSHIP SERVICE</p><h2>Order of worship</h2><p>Arrange the order of service. These items can be included in the printed bulletin.</p></div><button type="button" onClick={addOrderItem} className="service-secondary">+ Add item</button></div>
      <div className="service-order-list">{data.order_of_service.map((item,index)=><div key={item.id} className="service-order-item">
        <span className="service-order-number">{String(index+1).padStart(2,"0")}</span><div className="service-order-inputs"><label>Item name<input maxLength={150} value={item.label} onChange={e=>updateItem(item.id,"label",e.target.value)}/></label><label>Notes (optional)<input maxLength={750} value={item.notes} onChange={e=>updateItem(item.id,"notes",e.target.value)}/></label></div>
        <div className="service-order-actions"><button type="button" disabled={index===0} onClick={()=>moveItem(index,-1)} aria-label={"Move "+item.label+" up"}>↑</button><button type="button" disabled={index===data.order_of_service.length-1} onClick={()=>moveItem(index,1)} aria-label={"Move "+item.label+" down"}>↓</button><button type="button" onClick={()=>update("order_of_service",data.order_of_service.filter(x=>x.id!==item.id))} aria-label={"Remove "+item.label}>×</button></div>
       </div>)}</div>
     </section>
    </div>
    <div className="service-side-column">
     <section className="service-card"><p className="service-kicker">03 / MEDIA</p><h2>Service media</h2><p className="service-helper">Store approved links for streaming and recordings. This does not automatically publish to the public website.</p>
      {([["livestream_url","Livestream URL"],["recording_url","Sermon video / recording URL"],["audio_url","Sermon audio URL"]] as const).map(([key,label])=><label className="service-field" key={key}>{label}<input type="url" maxLength={500} placeholder="https://" value={data[key]} onChange={e=>update(key,e.target.value)}/></label>)}
     </section>
     <section className="service-card"><p className="service-kicker">04 / PREPARATION</p><h2>Service readiness</h2><label className="service-field">Planning status<select value={data.status} onChange={e=>update("status",e.target.value as "draft"|"ready")}><option value="draft">Draft — still preparing</option><option value="ready">Ready for bulletin preparation</option></select></label>
      <label className="service-check"><input type="checkbox" checked={data.include_in_bulletin} onChange={e=>update("include_in_bulletin",e.target.checked)}/><span><strong>Allow inclusion in the bulletin</strong><small>When enabled, editors can copy the sermon and worship order into this Sunday’s bulletin.</small></span></label>
      <p className="service-helper">Saving here never overwrites a finished bulletin. Staff choose when to import updated details.</p>
      <button className="service-save service-save-full" type="submit" disabled={saving}>{saving?"Saving…":"Save service details"}</button>
     </section>
    </div>
   </div>}
  </form>
 </main>;
}

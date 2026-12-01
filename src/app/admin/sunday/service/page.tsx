"use client";
import Link from "next/link";
import {FormEvent,useEffect,useMemo,useState} from "react";
import {recommendPassages,nltPassageUrl} from "@/lib/sermon-scripture-study";
import {defaultService,SundayService,SundayServiceInput} from "@/lib/sunday-services";
import {longDate,nextSunday} from "@/lib/bulletins";
import "./page.css";

const starter=(date:string)=>defaultService(date);
export default function ServiceDetailsPage(){
 const [date,setDate]=useState(nextSunday());
 const [data,setData]=useState<SundayServiceInput>(()=>starter(nextSunday()));
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false);
 const [dirty,setDirty]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState("");
 const [researchTopic,setResearchTopic]=useState("");
 const recommendations=useMemo(()=>recommendPassages(data.scripture,researchTopic||data.sermon_big_idea||data.sermon_title),[data.scripture,data.sermon_big_idea,data.sermon_title,researchTopic]);
 useEffect(()=>{const value=new URLSearchParams(window.location.search).get("date");if(value&&/^\d{4}-\d{2}-\d{2}$/.test(value))void Promise.resolve().then(()=>setDate(value));},[]);
 useEffect(()=>{let active=true;
  async function load(){try{const response=await fetch("/api/admin/sunday-services?date="+encodeURIComponent(date),{credentials:"same-origin",cache:"no-store"});const rows:SundayService[]|{error?:string}=await response.json().catch(()=>({}));if(!response.ok)throw new Error(Array.isArray(rows)?"Unable to load service details.":rows.error||"Unable to load service details.");if(active){setData(Array.isArray(rows)&&rows[0]?rows[0]:starter(date));setDirty(false);setError("");setNotice("");}}
   catch(reason){if(active)setError(reason instanceof Error?reason.message:"Unable to load service details.");}finally{if(active)setLoading(false);}}
  void load();return()=>{active=false;};
 },[date]);
 function update<K extends keyof SundayServiceInput>(key:K,value:SundayServiceInput[K]){setData(prev=>({...prev,[key]:value}));setDirty(true);setNotice("");}
 function changeDate(next:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(next))return;if(dirty&&!window.confirm("Leave this Sunday without saving your changes?"))return;setLoading(true);setDate(next);}
 function addOutlinePoint(){update("sermon_outline",[...data.sermon_outline,{id:crypto.randomUUID(),heading:"New sermon point",notes:"",scripture:""}]);}
 function updateOutline(id:string,key:"heading"|"notes"|"scripture",value:string){update("sermon_outline",data.sermon_outline.map(p=>p.id===id?{...p,[key]:value}:p));}
 function moveOutline(index:number,delta:number){const target=index+delta;if(target<0||target>=data.sermon_outline.length)return;const values=[...data.sermon_outline];[values[index],values[target]]=[values[target],values[index]];update("sermon_outline",values);}
 function addReference(reference:string,reason:string,connection:string){if(data.supporting_scriptures.some(s=>s.reference.toLowerCase()===reference.toLowerCase()))return;update("supporting_scriptures",[...data.supporting_scriptures,{reference,reason,connection}]);}
 function addManualReference(){const value=window.prompt("Enter a Bible passage reference (for example, Romans 8:28):");if(value&&value.trim()&&value.length<=180)addReference(value.trim(),"Pastor-selected passage","Additional study");}
 function downloadManuscript(){
  const lines=[
   data.sermon_title||"Untitled Sermon",
   "Sunday: "+date,
   data.speaker?"Speaker: "+data.speaker:"",
   data.sermon_series?"Series: "+data.sermon_series:"",
   data.scripture?"Primary Scripture (NLT): "+data.scripture:"",
   "",
   "CENTRAL MESSAGE",
   data.sermon_big_idea,
   "",
   "SERMON OUTLINE",
   ...data.sermon_outline.flatMap((point,index)=>[(index+1)+". "+point.heading,point.scripture?"Scripture: "+point.scripture:"",point.notes,""]),
   "SUPPORTING SCRIPTURE",
   ...data.supporting_scriptures.map(item=>item.reference+(item.reason?" — "+item.reason:"")),
   "",
   "APPLICATION / INVITATION",
   data.application_notes,
   "",
   "CLOSING PRAYER",
   data.closing_prayer,
   "",
   "Scripture references are intended to be read in the NLT. This export does not include Bible text."
  ].join("\n");
  const url=URL.createObjectURL(new Blob([lines],{type:"text/plain;charset=utf-8"}));
  const link=document.createElement("a");link.href=url;link.download="sermon-"+date+".txt";document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 function addOrderItem(){update("order_of_service",[...data.order_of_service,{id:crypto.randomUUID(),label:"New service item",notes:""}]);}
 function moveItem(index:number,amount:number){const to=index+amount;if(to<0||to>=data.order_of_service.length)return;const items=[...data.order_of_service];[items[index],items[to]]=[items[to],items[index]];update("order_of_service",items);}
 function updateItem(id:string,key:"label"|"notes",value:string){update("order_of_service",data.order_of_service.map(item=>item.id===id?{...item,[key]:value}:item));}
 async function save(e:FormEvent<HTMLFormElement>){e.preventDefault();setSaving(true);setError("");setNotice("");
  try{const response=await fetch("/api/admin/sunday-services",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});const body:SundayService|{error?:string}=await response.json().catch(()=>({}));if(!response.ok)throw new Error("error" in body?body.error||"Unable to save service.":"Unable to save service.");setDirty(false);setNotice("Service details saved. Use the Bulletin Editor to insert or refresh this Sunday's service content.");}
  catch(reason){setError(reason instanceof Error?reason.message:"Unable to save service.");}finally{setSaving(false);}
 }
 const fields:[keyof SundayServiceInput,string,number][]=[["sermon_title","Sermon title",180],["sermon_series","Sermon series (optional)",150],["speaker","Pastor / speaker",150]];
 return <main className="church-admin-page service-workspace">
  <header className="service-workspace-heading"><div><p className="service-kicker">SUNDAY PUBLISHING / SERVICE DETAILS</p><h1>Pastor&apos;s Sermon Builder</h1><p>Build the sermon foundation and worship order here, then open Writing Studio for the full manuscript, research desk, and revision history. Scripture references can be read in your own NLT Bible.</p></div><Link className="service-back" href={"/admin/sunday?date="+encodeURIComponent(date)}>← Sunday Publishing Center</Link></header>
  <form onSubmit={save}>
   <section className="service-card service-date-card"><div><label htmlFor="service-date">Sunday service date</label><input id="service-date" type="date" value={date} onChange={e=>changeDate(e.target.value)} required/></div><div><span className="service-small-label">Current selection</span><strong>{longDate(date)}</strong><span className="service-muted">{dirty?"Unsaved changes":"Service planning workspace"}</span></div><div className="sermon-header-actions"><Link href={"/admin/sunday/service/write?date="+encodeURIComponent(date)} className="service-save" style={{textDecoration:"none"}}>Open Writing Studio</Link><button type="button" className="service-secondary" onClick={downloadManuscript} disabled={loading}>Export sermon notes</button><button className="service-save" type="submit" disabled={saving||loading}>{saving?"Saving…":"Save service details"}</button></div></section>
   {error&&<p role="alert" className="service-message service-message-error">{error}</p>}{notice&&<p role="status" className="service-message">{notice}</p>}
   {loading?<section className="service-card" role="status">Loading saved service details…</section>:
   <div className="service-workspace-grid">
    <div className="service-main-column">
     <section className="service-card"><div className="service-section-heading"><div><p className="service-kicker">01 / MESSAGE FOUNDATION</p><h2>Sermon foundation</h2><p>Begin with a passage and the central idea you want the congregation to take away.</p></div></div>
      <div className="service-form-grid">
       {fields.map(([key,label,max])=><label key={key}>{label}<input value={data[key] as string} maxLength={max} onChange={e=>update(key,e.target.value)}/></label>)}
       <label>Primary Scripture (NLT)<input maxLength={400} placeholder="e.g. Proverbs 3:5-6" value={data.scripture} onChange={e=>update("scripture",e.target.value)}/></label>
       <label>Service time<input maxLength={60} value={data.service_time} onChange={e=>update("service_time",e.target.value)}/></label>
      </div>
      <label className="service-field">Central message / big idea<textarea rows={3} maxLength={1000} value={data.sermon_big_idea} onChange={e=>update("sermon_big_idea",e.target.value)} placeholder="What truth do I want people to understand and remember?"/></label>
      <label className="service-field">Sermon summary / description<textarea rows={5} maxLength={5000} value={data.summary} onChange={e=>update("summary",e.target.value)} placeholder="A short overview of the sermon…"/></label>
      <label className="service-field">Service notes (staff only)<textarea rows={3} maxLength={5000} value={data.service_notes} onChange={e=>update("service_notes",e.target.value)} placeholder="Notes for the worship team or office…"/></label>
     </section>
     <section className="service-card">
      <div className="service-section-heading"><div><p className="service-kicker">02 / SCRIPTURE STUDY</p><h2>Related Bible passages</h2><p>Find Scripture references that can support or challenge your sermon theme. Review the surrounding context before using a suggestion.</p></div></div>
      <div className="sermon-research-controls"><label>Focus topic (optional)<input maxLength={250} placeholder="e.g. Trusting God through uncertainty" value={researchTopic} onChange={e=>setResearchTopic(e.target.value)}/></label><span className="sermon-nlt-label">Study translation: NLT</span></div>
      {data.scripture&&<a className="sermon-reference-link" href={nltPassageUrl(data.scripture)} target="_blank" rel="noopener noreferrer">Read {data.scripture} in NLT ↗</a>}
      {recommendations?<><div className="sermon-suggestion-heading">Suggestions for: <strong>{recommendations.theme}</strong></div>
       <div className="sermon-suggestions">{recommendations.suggestions.map(item=>{const added=data.supporting_scriptures.some(v=>v.reference.toLowerCase()===item.reference.toLowerCase());return <article className="sermon-suggestion" key={item.reference}><div className="sermon-suggestion-top"><strong>{item.reference}</strong><small>{item.connection}</small></div><p>{item.reason}</p><div className="sermon-suggestion-actions"><a href={nltPassageUrl(item.reference)} target="_blank" rel="noopener noreferrer">Read NLT ↗</a><button type="button" disabled={added||data.supporting_scriptures.length>=25} onClick={()=>addReference(item.reference,item.reason,item.connection)}>{added?"Added":"Add to sermon"}</button></div></article>})}</div>
      </>:<p className="service-helper">Enter a primary passage or a topic such as prayer, trust, forgiveness, grace, hope, or discipleship to see curated suggestions. Not every Bible passage has a prepared recommendation yet.</p>}
      <div className="sermon-saved-reference-heading"><h3>Saved supporting passages ({data.supporting_scriptures.length})</h3><button type="button" className="service-secondary" onClick={addManualReference} disabled={data.supporting_scriptures.length>=25}>+ Add reference</button></div>
      {data.supporting_scriptures.length===0?<p className="service-helper">No supporting passages saved yet. Add a recommendation to begin your reference list.</p>:<div className="sermon-saved-references">{data.supporting_scriptures.map(item=><div className="sermon-saved-reference" key={item.reference}><div><strong>{item.reference}</strong><p>{item.reason}</p></div><div className="sermon-suggestion-actions"><a href={nltPassageUrl(item.reference)} target="_blank" rel="noopener noreferrer">Read NLT ↗</a><button type="button" onClick={()=>update("supporting_scriptures",data.supporting_scriptures.filter(v=>v.reference!==item.reference))}>Remove</button></div></div>)}</div>}
      <p className="service-helper">Suggestions are a curated starting point, not an AI exegesis or a guarantee that a passage supports the proposed interpretation. Scripture text is viewed through the NLT Bible reading website, not copied into this application.</p>
     </section>
     <section className="service-card"><div className="service-section-heading"><div><p className="service-kicker">03 / SERMON DEVELOPMENT</p><h2>Build your sermon outline</h2><p>Draft main points, supporting passages, explanation, and application.</p></div><button type="button" className="service-secondary" disabled={data.sermon_outline.length>=20} onClick={addOutlinePoint}>+ Add point</button></div>
      {data.sermon_outline.length===0?<p className="service-helper">Add your first teaching point to start the outline.</p>:<div className="sermon-outline-list">{data.sermon_outline.map((point,index)=><section className="sermon-outline-point" key={point.id}><div className="sermon-outline-point-heading"><strong>Point {index+1}</strong><div className="service-order-actions"><button type="button" disabled={index===0} onClick={()=>moveOutline(index,-1)}>↑</button><button type="button" disabled={index===data.sermon_outline.length-1} onClick={()=>moveOutline(index,1)}>↓</button><button type="button" onClick={()=>update("sermon_outline",data.sermon_outline.filter(p=>p.id!==point.id))}>×</button></div></div><label>Point heading<input maxLength={180} value={point.heading} onChange={e=>updateOutline(point.id,"heading",e.target.value)}/></label><label className="service-field">Supporting passage<input maxLength={400} value={point.scripture} placeholder="e.g. Romans 5:8" onChange={e=>updateOutline(point.id,"scripture",e.target.value)}/></label><label className="service-field">Teaching notes<textarea rows={5} maxLength={5000} value={point.notes} onChange={e=>updateOutline(point.id,"notes",e.target.value)} placeholder="Explanation, illustration, application, transition…"/></label></section>)}</div>}
      <label className="service-field">Application / invitation<textarea rows={4} maxLength={5000} value={data.application_notes} onChange={e=>update("application_notes",e.target.value)} placeholder="What should the congregation do with this message?"/></label>
      <label className="service-field">Closing prayer / reflection<textarea rows={4} maxLength={3000} value={data.closing_prayer} onChange={e=>update("closing_prayer",e.target.value)}/></label>
     </section>
     <section className="service-card"><div className="service-section-heading"><div><p className="service-kicker">04 / WORSHIP SERVICE</p><h2>Order of worship</h2><p>Arrange the order of service. These items can be included in the printed bulletin.</p></div><button type="button" onClick={addOrderItem} className="service-secondary">+ Add item</button></div>
      <div className="service-order-list">{data.order_of_service.map((item,index)=><div key={item.id} className="service-order-item">
        <span className="service-order-number">{String(index+1).padStart(2,"0")}</span><div className="service-order-inputs"><label>Item name<input maxLength={150} value={item.label} onChange={e=>updateItem(item.id,"label",e.target.value)}/></label><label>Notes (optional)<input maxLength={750} value={item.notes} onChange={e=>updateItem(item.id,"notes",e.target.value)}/></label></div>
        <div className="service-order-actions"><button type="button" disabled={index===0} onClick={()=>moveItem(index,-1)} aria-label={"Move "+item.label+" up"}>↑</button><button type="button" disabled={index===data.order_of_service.length-1} onClick={()=>moveItem(index,1)} aria-label={"Move "+item.label+" down"}>↓</button><button type="button" onClick={()=>update("order_of_service",data.order_of_service.filter(x=>x.id!==item.id))} aria-label={"Remove "+item.label}>×</button></div>
       </div>)}</div>
     </section>
    </div>
    <div className="service-side-column">
     <section className="service-card"><p className="service-kicker">05 / MEDIA</p><h2>Service media</h2><p className="service-helper">Store approved links for streaming and recordings. This does not automatically publish to the public website.</p>
      {([["livestream_url","Livestream URL"],["recording_url","Sermon video / recording URL"],["audio_url","Sermon audio URL"]] as const).map(([key,label])=><label className="service-field" key={key}>{label}<input type="url" maxLength={500} placeholder="https://" value={data[key]} onChange={e=>update(key,e.target.value)}/></label>)}
     </section>
     <section className="service-card"><p className="service-kicker">06 / PREPARATION</p><h2>Service readiness</h2><label className="service-field">Planning status<select value={data.status} onChange={e=>update("status",e.target.value as "draft"|"ready")}><option value="draft">Draft — still preparing</option><option value="ready">Ready for bulletin preparation</option></select></label>
      <label className="service-check"><input type="checkbox" checked={data.include_in_bulletin} onChange={e=>update("include_in_bulletin",e.target.checked)}/><span><strong>Allow inclusion in the bulletin</strong><small>When enabled, editors can copy the sermon and worship order into this Sunday’s bulletin.</small></span></label>
      <p className="service-helper">Sermon notes remain private to Church Office. Saving here does not publish the manuscript online or overwrite an existing bulletin.</p>
      <button className="service-save service-save-full" type="submit" disabled={saving}>{saving?"Saving…":"Save service details"}</button>
     </section>
    </div>
   </div>}
  </form>
 </main>;
}

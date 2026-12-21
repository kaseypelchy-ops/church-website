"use client";
import {useEffect,useState,type FormEvent} from "react";
import {categories,caseStatuses,visitKinds,sharingLabels,type CareCase,type CareData} from "@/lib/pastoral-care";

const endpoint="/api/admin/pastoral-care";
const empty:Omit<CareCase,"id">={title:"",category:"general",status:"new",priority:"normal",person_id:null,household_id:null,assigned_to:null,confidentiality:"pastor"};
async function request(method="GET",value?:unknown){
 const res=await fetch(endpoint,{method,cache:"no-store",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:value===undefined?undefined:JSON.stringify(value)});
 const data=await res.json().catch(()=>({}));if(!res.ok)throw Error(data.error||"Pastoral care unavailable.");return data;
}
export function PastoralCare(){
 const [data,setData]=useState<CareData|null>(null),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true),[selected,setSelected]=useState<string|null>(null),[draft,setDraft]=useState<Omit<CareCase,"id">|null>(null),[editing,setEditing]=useState<string|null>(null),[filter,setFilter]=useState("active");
 const [note,setNote]=useState(""),[task,setTask]=useState({title:"",due_date:""}),[visit,setVisit]=useState({visit_kind:"home",visit_date:""});
 useEffect(()=>{let alive=true;request().then(d=>{if(alive)setData(d)}).catch(e=>{if(alive)setError(e.message)}).finally(()=>{if(alive)setLoading(false)});return()=>{alive=false}},[]);
 const refresh=async()=>{setError("");setBusy(true);try{setData(await request())}catch(e){setData(null);setError(e instanceof Error?e.message:"Unable to refresh.")}finally{setBusy(false)}};
 const save=async(kind:string,body:object,id?:string,onSaved?:()=>void)=>{
  if(busy)return;setBusy(true);setError("");setNotice("");
  try{await request(id?"PATCH":"POST",{kind,...body,...(id?{id}:{})});setNotice("Saved.");onSaved?.();try{setData(await request())}catch{setData(null);setError("Saved, but unable to refresh. Reload this page.")}}catch(e){setError(e instanceof Error?e.message:"Unable to save.")}finally{setBusy(false)}
 };
 const pastor=data?.role==="pastor",current=data?.cases.find(c=>c.id===selected);
 const person=(id:string|null)=>{const p=data?.people.find(p=>p.id===id);return p?p.first_name+" "+p.last_name:""};
 const household=(id:string|null)=>data?.households.find(h=>h.id===id)?.name||"";
 const assignee=(id:string|null)=>data?.roster.find(r=>r.user_id===id)?.display_name||"Unassigned";
 const start=(c?:CareCase)=>{setEditing(c?.id||null);setDraft(c?{...c}:empty);setNotice("");setError("")};
 const today=new Date().toLocaleDateString("en-CA",{timeZone:"America/New_York"});
 const visible=data?.cases.filter(c=>filter==="all"||(filter==="active"?!["resolved","archived"].includes(c.status):c.status===filter))||[];
 const selectCase=(id:string)=>{setSelected(id);setNote("");setTask({title:"",due_date:""});setVisit({visit_kind:"home",visit_date:""});setDraft(null);};
 return <div className="church-admin-wrap church-task-center">
  <header className="church-admin-header"><p className="eyebrow dark">CHURCH OFFICE · PASTORAL CARE</p><h1>Pastoral Care</h1><p>Care for people, coordinate visits, review prayer requests and keep track of follow-ups. Restricted to authorized pastoral staff.</p></header>
  {error&&<p className="church-admin-error" role="alert">{error}</p>}{notice&&<p role="status" className="church-admin-notice">{notice}</p>}
  {loading?<p role="status">Loading pastoral care…</p>:!data?<button disabled={busy} onClick={refresh}>Retry access</button>:<>
   <div className="church-task-toolbar"><p>{pastor?"Pastor access":"Assigned caregiver access"}</p><div><button disabled={busy} onClick={refresh}>Refresh</button>{pastor&&<button className="church-task-primary" onClick={()=>start()}>+ New care record</button>}</div></div>
   <div className="church-task-metrics"><div><strong>{data.cases.filter(c=>!["resolved","archived"].includes(c.status)).length}</strong><span>Open care records</span></div><div><strong>{data.tasks.filter(t=>t.status==="open"&&t.due_date<=today).length}</strong><span>Follow-ups due</span></div><div><strong>{data.visits.filter(v=>v.status==="scheduled").length}</strong><span>Scheduled visits</span></div></div>
   {draft&&pastor&&<section className="church-admin-panel"><h2>{editing?"Edit care record":"New care record"}</h2>
    <form className="church-form" onSubmit={e=>{e.preventDefault();void save("case",draft,editing||undefined,()=>{setDraft(null);setEditing(null)})}}>
     <label>Care title (keep this brief)<input required maxLength={160} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
     <div className="form-row"><label>Category<select value={draft.category} onChange={e=>setDraft({...draft,category:e.target.value as CareCase["category"]})}>{Object.entries(categories).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><label>Status<select value={draft.status} onChange={e=>setDraft({...draft,status:e.target.value as CareCase["status"]})}>{Object.entries(caseStatuses).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label></div>
     <div className="form-row"><label>Person<select value={draft.person_id||""} onChange={e=>setDraft({...draft,person_id:e.target.value||null})}><option value="">No person selected</option>{data.people.map(p=><option key={p.id} value={p.id}>{p.first_name} {p.last_name}</option>)}</select></label><label>Household<select value={draft.household_id||""} onChange={e=>setDraft({...draft,household_id:e.target.value||null})}><option value="">No household selected</option>{data.households.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}</select></label></div>
     <div className="form-row"><label>Confidentiality<select value={draft.confidentiality} onChange={e=>setDraft({...draft,confidentiality:e.target.value as CareCase["confidentiality"]})}><option value="pastor">Pastors only</option><option value="assigned">Pastor and assigned caregiver</option></select></label><label>Assigned caregiver<select required={draft.confidentiality==="assigned"} value={draft.assigned_to||""} onChange={e=>setDraft({...draft,assigned_to:e.target.value||null})}><option value="">Unassigned</option>{data.roster.map(r=><option key={r.user_id} value={r.user_id}>{r.display_name}</option>)}</select></label></div>
     <label>Priority<select value={draft.priority} onChange={e=>setDraft({...draft,priority:e.target.value as CareCase["priority"]})}><option value="normal">Normal</option><option value="high">High</option></select></label>
     <p className="church-form-hint">Assigned caregivers can see the case title, related person or household, tasks and visits. Confidential notes are always pastor-only.</p>
     <div className="church-task-actions"><button type="submit" className="church-task-primary" disabled={busy}>Save record</button><button type="button" onClick={()=>setDraft(null)}>Cancel</button></div>
    </form></section>}
   <section className="church-admin-panel"><div className="church-task-section-head"><h2>Care records</h2><label>Show <select value={filter} onChange={e=>setFilter(e.target.value)}><option value="active">Open</option><option value="resolved">Resolved</option><option value="archived">Archived</option><option value="all">All</option></select></label></div>
    {visible.length===0?<p>No matching care records.</p>:<div className="church-task-manual-list">{visible.map(c=><article className="church-task-manual" key={c.id}><div><h3>{c.title}</h3><p>{categories[c.category]} · {caseStatuses[c.status]}{c.priority==="high"?" · High priority":""}</p><small>{[person(c.person_id),household(c.household_id),assignee(c.assigned_to)].filter(Boolean).join(" · ")}</small></div><button type="button" onClick={()=>selectCase(c.id)}>Open record</button></article>)}</div>}
   </section>
   {current&&<section className="church-admin-panel">
    <div className="church-task-section-head"><div><h2>{current.title}</h2><p>{categories[current.category]} · {caseStatuses[current.status]} · {current.confidentiality==="pastor"?"Pastors only":"Assigned care"}</p></div><div className="church-task-actions">{pastor&&<button onClick={()=>start(current)}>Edit record</button>}<button onClick={()=>setSelected(null)}>Close record</button></div></div>
    {pastor&&<section><h3>Confidential notes</h3><p className="church-form-hint">Pastors only. Do not record unnecessary personal or medical details.</p>
     {data.notes.filter(n=>n.case_id===current.id).map(n=><article key={n.id} className="church-task-manual"><div><small>{new Date(n.created_at).toLocaleDateString("en-US",{timeZone:"America/New_York"})}</small><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{n.body}</p></div></article>)}
     <form className="church-form" onSubmit={(e:FormEvent)=>{e.preventDefault();void save("note",{case_id:current.id,body:note},undefined,()=>setNote(""))}}><label>Add note<textarea required maxLength={5000} rows={3} value={note} onChange={e=>setNote(e.target.value)}/></label><button disabled={busy} type="submit">Save confidential note</button></form>
    </section>}
    <section style={{marginTop:24}}><h3>Follow-ups</h3>{data.tasks.filter(t=>t.case_id===current.id).map(t=><article key={t.id} className="church-task-manual"><div><strong>{t.title}</strong><p>{t.due_date} · {t.status==="done"?"Completed":t.due_date<today?"Overdue":"Open"}</p></div><button disabled={busy} onClick={()=>save("task",{status:t.status==="open"?"done":"open"},t.id)}>{t.status==="open"?"Complete":"Reopen"}</button></article>)}
     <form className="church-form" onSubmit={e=>{e.preventDefault();void save("task",{case_id:current.id,...task},undefined,()=>setTask({title:"",due_date:""}))}}><div className="form-row"><label>Follow-up title<input required maxLength={160} value={task.title} onChange={e=>setTask({...task,title:e.target.value})}/></label><label>Due date<input required type="date" value={task.due_date} onChange={e=>setTask({...task,due_date:e.target.value})}/></label></div><button disabled={busy} type="submit">Add follow-up</button></form>
    </section>
    <section style={{marginTop:24}}><h3>Visitations</h3>{data.visits.filter(v=>v.case_id===current.id).map(v=><article key={v.id} className="church-task-manual"><div><strong>{visitKinds[v.kind]}</strong><p>{v.visit_date} · {v.status}</p></div><label>Visit status<select disabled={busy} value={v.status} onChange={e=>save("visit",{status:e.target.value},v.id)}><option value="scheduled">Scheduled</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select></label></article>)}
     <form className="church-form" onSubmit={e=>{e.preventDefault();void save("visit",{case_id:current.id,...visit},undefined,()=>setVisit({visit_kind:"home",visit_date:""}))}}><div className="form-row"><label>Visit type<select value={visit.visit_kind} onChange={e=>setVisit({...visit,visit_kind:e.target.value})}>{Object.entries(visitKinds).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><label>Date<input required type="date" value={visit.visit_date} onChange={e=>setVisit({...visit,visit_date:e.target.value})}/></label></div><button disabled={busy} type="submit">Schedule visit</button></form>
    </section>
   </section>}
   {pastor&&<section className="church-admin-panel"><h2>Prayer requests ({data.prayers.filter(p=>p.status==="new").length} new)</h2><p>Requests from the public contact page are private by default. Sharing preference is not automatic permission to publish.</p>{data.prayers.length===0?<p>No prayer requests yet.</p>:data.prayers.map(p=><article key={p.id} className="church-task-manual"><div style={{minWidth:0}}><h3>{p.full_name||"Anonymous"}</h3><small>{p.email&&p.email+" · "}{new Date(p.created_at).toLocaleDateString("en-US",{timeZone:"America/New_York"})} · {sharingLabels[p.sharing_preference]}</small><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{p.message}</p></div><label>Review status<select disabled={busy} value={p.status} onChange={e=>save("prayer",{status:e.target.value},p.id)}><option value="new">New</option><option value="reviewed">Reviewed</option><option value="closed">Closed</option></select></label></article>)}</section>}
  </>}
 </div>;
}

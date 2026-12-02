"use client";
import Link from "next/link";
import {useCallback,useEffect,useMemo,useState,type FormEvent} from "react";
import {areaNames,taskAreas,taskOverdue,type ChurchTask,type TaskArea,type WorkSignal} from "@/lib/church-office-tasks";
import type {ChurchWorkspace} from "@/lib/church-office-workspaces";
import {useChurchWorkspace} from "@/components/admin/workspace-picker";

type TaskResponse={tasks:ChurchTask[];signals:WorkSignal[];userId:string};
type Draft={title:string;details:string;area:TaskArea;priority:"normal"|"high";due_date:string;assigned_to:string;status:"open"|"in_progress"|"done"};
const empty=():Draft=>({title:"",details:"",area:"general",priority:"normal",due_date:"",assigned_to:"",status:"open"});
const areaByWorkspace:Record<ChurchWorkspace,TaskArea[]>={
 all:[...taskAreas],
 hospitality:["hospitality","volunteers","events","communications","general"],
 people_bulletins:["people","sunday","volunteers","communications","general"],
 missions:["missions","volunteers","events","communications","general"],
 worship:["worship","sunday","volunteers","communications","general"]
};
async function send<T>(url:string,init?:RequestInit):Promise<T>{
 const response=await fetch(url,{...init,credentials:"same-origin",cache:"no-store"});
 const body=await response.json().catch(()=>({error:"No response from the server."}));
 if(!response.ok)throw new Error(body.error||"Unable to load tasks.");
 return body as T;
}
const statusLabel=(s:ChurchTask["status"])=>s==="in_progress"?"In progress":s==="done"?"Completed":"To do";
export function ChurchTaskCenter({compact=false,workspace="all"}:{compact?:boolean;workspace?:ChurchWorkspace}){
 const [data,setData]=useState<TaskResponse|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[message,setMessage]=useState("");
 const [filter,setFilter]=useState<"open"|"all"|"done">("open"),[areaFilter,setAreaFilter]=useState("all");
 const [draft,setDraft]=useState<Draft|null>(null),[editing,setEditing]=useState<string|null>(null);
 const savedView=useChurchWorkspace(!compact);
 const allowed=areaByWorkspace[compact?workspace:savedView.workspace];
 const load=useCallback(async()=>{setData(await send<TaskResponse>("/api/admin/tasks"));},[]);
 useEffect(()=>{let alive=true;send<TaskResponse>("/api/admin/tasks").then(v=>{if(alive)setData(v)}).catch(e=>{if(alive)setError(e instanceof Error?e.message:"Unable to load tasks.")}).finally(()=>{if(alive)setLoading(false)});return()=>{alive=false}},[]);
 const tasks=useMemo(()=>data?.tasks.filter(t=>allowed.includes(t.area))||[],[data,allowed]);
 const signals=useMemo(()=>data?.signals.filter(s=>allowed.includes(s.area))||[],[data,allowed]);
 const pendingTasks=tasks.filter(t=>t.status!=="done"),pendingSignals=signals.filter(s=>s.count>0);
 const today=new Date().toLocaleDateString("en-CA",{timeZone:"America/New_York"});
 const overdue=pendingTasks.filter(t=>taskOverdue(t,today)).length;
 const shown=tasks.filter(t=>(filter==="all"||filter==="done"&&t.status==="done"||filter==="open"&&t.status!=="done")&&(areaFilter==="all"||t.area===areaFilter)).sort((a,b)=>Number(b.priority==="high")-Number(a.priority==="high")||String(a.due_date||"9999").localeCompare(String(b.due_date||"9999"))||b.created_at.localeCompare(a.created_at));
 const start=(item?:ChurchTask)=>{
  setDraft(item?{title:item.title,details:item.details,area:item.area,priority:item.priority,due_date:item.due_date||"",assigned_to:item.assigned_to||"",status:item.status}:empty());
  setEditing(item?.id||null);setError("");setMessage("");
 };
 const save=async(e:FormEvent<HTMLFormElement>)=>{
  e.preventDefault();if(!draft||busy)return;setBusy(true);setError("");setMessage("");
  try{
   const payload={...draft,due_date:draft.due_date||null,assigned_to:draft.assigned_to||null};
   await send("/api/admin/tasks"+(editing?"?id="+editing:""),{method:editing?"PATCH":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
   await load();setMessage(editing?"Task updated.":"Task created.");setDraft(null);setEditing(null);
  }catch(e){setError(e instanceof Error?e.message:"Unable to save task.")}finally{setBusy(false)}
 };
 const mark=async(task:ChurchTask,status:ChurchTask["status"])=>{
  if(busy)return;setBusy(true);setError("");setMessage("");
  try{
   await send("/api/admin/tasks?id="+task.id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({title:task.title,details:task.details,area:task.area,status,priority:task.priority,due_date:task.due_date,assigned_to:task.assigned_to})});
   await load();setMessage(status==="done"?"Task completed.":"Task reopened.");
  }catch(e){setError(e instanceof Error?e.message:"Unable to update task.")}finally{setBusy(false)}
 };
 if(compact)return <section className="church-office-section church-unified-work" aria-label="Unified task management">
  <div className="church-office-section-heading"><div><p className="church-office-kicker">TODAY&apos;S WORK</p><h2>Work to do</h2><p>Follow-ups and preparation from across Church Office, in one place.</p></div><Link className="church-office-small-button" href="/admin/tasks">Open task center</Link></div>
  {loading?<p role="status">Checking tasks…</p>:error?<p role="alert" className="church-admin-error">{error}</p>:
   <div className="church-unified-work-summary"><div><strong>{pendingTasks.length}</strong><span>Staff tasks</span></div><div><strong>{pendingSignals.reduce((n,s)=>n+s.count,0)}</strong><span>Items needing attention</span></div><div><strong>{overdue}</strong><span>Overdue tasks</span></div></div>}
  {!loading&&!error&&<div className="church-unified-work-previews">
   {pendingSignals.slice(0,3).map(s=><Link key={s.id} href={s.href}><span>{s.title}</span><strong>{s.count}</strong></Link>)}
   {pendingTasks.slice(0,3).map(t=><Link key={t.id} href="/admin/tasks"><span>{t.title}</span><small>{t.due_date||areaNames[t.area]}</small></Link>)}
   {pendingTasks.length===0&&pendingSignals.length===0&&<p>Nothing outstanding in the selected ministry view.</p>}
  </div>}
 </section>;
 return <div className="church-admin-wrap church-task-center">
  <header className="church-admin-header"><p className="eyebrow dark">CHURCH OFFICE · OPERATIONS</p><h1>Task Center</h1><p>See what needs attention across the church, assign yourself work, and track completion. Source alerts update automatically when their records change.</p></header>
  <div className="church-task-toolbar"><Link href="/admin">← Church Office Home</Link><div><button type="button" onClick={()=>{setLoading(true);void load().catch(e=>setError(String(e))).finally(()=>setLoading(false))}}>Refresh</button><button type="button" className="church-task-primary" onClick={()=>start()}>+ Add task</button></div></div>
  {error&&<p role="alert" className="church-admin-error">{error}</p>}
  {message&&<p role="status" className="church-admin-notice">{message}</p>}
  {loading?<section className="church-admin-panel"><p>Loading church tasks…</p></section>:<>
   <div className="church-task-metrics"><div><strong>{pendingTasks.length}</strong><span>Staff tasks open</span></div><div><strong>{pendingSignals.reduce((n,s)=>n+s.count,0)}</strong><span>Source records needing attention</span></div><div><strong>{overdue}</strong><span>Tasks overdue</span></div></div>
   <section className="church-admin-panel"><div className="church-task-section-head"><div><h2>Automatic work alerts</h2><p>These reflect existing church records. Open the source page to resolve them; they are not separate tasks to check off here.</p></div></div>
    {pendingSignals.length===0?<p>No automatic alerts in this workspace.</p>:<div className="church-task-signal-list">{pendingSignals.map(signal=><article key={signal.id} className="church-task-signal"><div><span className="church-task-count">{signal.count}</span><div><h3>{signal.title}</h3><p>{signal.detail}</p><small>{areaNames[signal.area]}</small></div></div><Link href={signal.href}>Review items →</Link></article>)}</div>}
   </section>
   <section className="church-admin-panel"><div className="church-task-section-head"><div><h2>Staff tasks</h2><p>Tasks created by your church staff. Mark them completed after the work is finished.</p></div><button className="church-task-primary" type="button" onClick={()=>start()}>+ Add task</button></div>
    <div className="church-task-filters"><label>Show<select value={filter} onChange={e=>setFilter(e.target.value as "open"|"all"|"done")}><option value="open">To do / In progress</option><option value="all">All tasks</option><option value="done">Completed</option></select></label>
    <label>Ministry<select value={areaFilter} onChange={e=>setAreaFilter(e.target.value)}><option value="all">All my workspace areas</option>{allowed.map(a=><option key={a} value={a}>{areaNames[a]}</option>)}</select></label></div>
    {shown.length===0?<p className="church-task-empty">No tasks in this view. Add a task to get started.</p>:
     <div className="church-task-manual-list">{shown.map(task=><article key={task.id} className="church-task-manual">
      <div><div className="church-task-title-line"><h3>{task.title}</h3>{task.priority==="high"&&<span className="church-task-tag">High priority</span>}{taskOverdue(task,today)&&<span className="church-task-tag overdue">Overdue</span>}</div>
       {task.details&&<p>{task.details}</p>}
       <small>{areaNames[task.area]} · {statusLabel(task.status)}{task.due_date?" · Due "+task.due_date:""} · {task.assigned_to===data?.userId?"Assigned to me":task.assigned_to?"Assigned to another staff member":"Unassigned"}</small>
      </div><div className="church-task-actions"><button type="button" onClick={()=>start(task)}>Edit</button>{task.status==="done"?<button disabled={busy} type="button" onClick={()=>void mark(task,"open")}>Reopen</button>:<button disabled={busy} type="button" className="church-task-primary" onClick={()=>void mark(task,"done")}>Mark done</button>}</div>
     </article>)}</div>}
   </section>
   {draft&&<section className="church-admin-panel church-task-editor" aria-label="Task editor"><div className="church-task-section-head"><h2>{editing?"Edit task":"Add a staff task"}</h2><button type="button" onClick={()=>setDraft(null)}>Close</button></div>
    <form className="church-event-form" onSubmit={save}>
     <label>What needs to be done?<input required minLength={3} maxLength={160} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})} placeholder="Prepare the welcome table for Sunday"/></label>
     <label>Details (optional)<textarea maxLength={2000} rows={3} value={draft.details} onChange={e=>setDraft({...draft,details:e.target.value})}/></label>
     <div className="church-task-form-grid">
      <label>Ministry / area<select value={draft.area} onChange={e=>setDraft({...draft,area:e.target.value as TaskArea})}>{taskAreas.map(a=><option key={a} value={a}>{areaNames[a]}</option>)}</select></label>
      <label>Due date<input type="date" value={draft.due_date} onChange={e=>setDraft({...draft,due_date:e.target.value})}/></label>
      <label>Priority<select value={draft.priority} onChange={e=>setDraft({...draft,priority:e.target.value as Draft["priority"]})}><option value="normal">Normal</option><option value="high">High</option></select></label>
      <label>Assignment<select value={draft.assigned_to===data?.userId?"me":draft.assigned_to?"other":"none"} onChange={e=>setDraft({...draft,assigned_to:e.target.value==="me"?data?.userId||"":""})}><option value="none">Unassigned</option><option value="me">Assign to me</option>{draft.assigned_to&&draft.assigned_to!==data?.userId&&<option value="other" disabled>Another staff member (unchanged)</option>}</select></label>
      <label>Status<select value={draft.status} onChange={e=>setDraft({...draft,status:e.target.value as Draft["status"]})}><option value="open">To do</option><option value="in_progress">In progress</option><option value="done">Completed</option></select></label>
     </div>
     <button className="church-task-primary" disabled={busy} type="submit">{busy?"Saving…":"Save task"}</button>
    </form>
   </section>}
   <p className="church-form-hint">The ministry selector changes which work is displayed; it does not grant database access. Staff roles and assignment to other people require a separate permissions rollout.</p>
  </>}
 </div>;
}

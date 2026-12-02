"use client";

import Link from "next/link";
import {useCallback,useEffect,useMemo,useState,type CSSProperties,type FormEvent} from "react";

type Person={id:string;first_name:string;last_name:string;archived:boolean};
type Team={id:string;name:string;category:string;active:boolean};
type Member={id:string;team_id:string;person_id:string;team_role:string;status:string};
type Shift={id:string;participation_id:string;starts_at:string;ends_at:string;location:string;status:string};
type ShiftStatus="assigned"|"confirmed"|"declined"|"completed"|"cancelled";
type Form={participation_id:string;date:string;time:string;minutes:string;location:string;status:ShiftStatus};
type Entry={shift:Shift;person:Person;team:Team;member:Member;day:string;time:string};

const zone="America/New_York";
const weekdays=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const emptyForm=(date:string):Form=>({participation_id:"",date,time:"10:00",minutes:"90",location:"",status:"assigned"});
const pad=(n:number)=>String(n).padStart(2,"0");
const dayKey=(y:number,m:number,d:number)=>y+"-"+pad(m+1)+"-"+pad(d);
const zonePart=(date:Date,key:string)=>{
 const parts=new Intl.DateTimeFormat("en-US",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(date);
 return Number(parts.find(part=>part.type===key)?.value||0);
};
function easternDay(iso:string){const d=new Date(iso);return dayKey(zonePart(d,"year"),zonePart(d,"month")-1,zonePart(d,"day"));}
function easternTime(iso:string){const d=new Date(iso);return pad(zonePart(d,"hour"))+":"+pad(zonePart(d,"minute"));}
function offsetMinutes(date:Date){
 const v=new Intl.DateTimeFormat("en-US",{timeZone:zone,timeZoneName:"shortOffset"}).formatToParts(date).find(p=>p.type==="timeZoneName")?.value||"GMT-5";
 const m=/GMT([+-])(\d{1,2})(?::(\d{2}))?/.exec(v);
 return m?(m[1]==="+"?1:-1)*(Number(m[2])*60+Number(m[3]||0)):-300;
}
function utcFromEastern(date:string,time:string){
 const [y,month,d]=date.split("-").map(Number),[h,minute]=time.split(":").map(Number);
 const wall=Date.UTC(y,month-1,d,h,minute);
 const first=wall-offsetMinutes(new Date(wall))*60000;
 const settled=wall-offsetMinutes(new Date(first))*60000;
 return new Date(settled);
}
function friendlyTime(iso:string){return new Date(iso).toLocaleTimeString("en-US",{timeZone:zone,hour:"numeric",minute:"2-digit"});}
async function getJSON(url:string,init?:RequestInit){
 const response=await fetch(url,{...init,credentials:"same-origin",cache:"no-store"});
 const body=await response.json().catch(()=>({error:"Unable to retrieve the requested information."}));
 if(!response.ok)throw new Error(body.error||"Request failed.");
 return body;
}

export function VolunteerPlanner(){
 const today=new Date();
 const [monthIndex,setMonthIndex]=useState(zonePart(today,"year")*12+zonePart(today,"month")-1);
 const [people,setPeople]=useState<Person[]>([]);
 const [teams,setTeams]=useState<Team[]>([]);
 const [members,setMembers]=useState<Member[]>([]);
 const [shifts,setShifts]=useState<Shift[]>([]);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [teamFilter,setTeamFilter]=useState("all");
 const [showCancelled,setShowCancelled]=useState(false);
 const [selectedDay,setSelectedDay]=useState<string|null>(null);
 const [editing,setEditing]=useState<string|null>(null);
 const year=Math.floor(monthIndex/12),month=((monthIndex%12)+12)%12;
 const monthLabel=new Intl.DateTimeFormat("en-US",{timeZone:"UTC",month:"long",year:"numeric"}).format(new Date(Date.UTC(year,month,1)));
 const days=new Date(Date.UTC(year,month+1,0)).getUTCDate();
 const firstWeekday=new Date(Date.UTC(year,month,1)).getUTCDay();
 const weeks=Math.ceil((firstWeekday+days)/7);
 const [form,setForm]=useState<Form>(()=>emptyForm(dayKey(zonePart(today,"year"),zonePart(today,"month")-1,zonePart(today,"day"))));
 const [showDetails,setShowDetails]=useState(true);
 const [view,setView]=useState<"calendar"|"roster">("calendar");
 const [displayMode,setDisplayMode]=useState<"counts"|"names">("counts");
 const [rosterDay,setRosterDay]=useState(dayKey(zonePart(today,"year"),zonePart(today,"month")-1,zonePart(today,"day")));
 const effectiveDisplay=teamFilter==="all"?displayMode:"names";

 const reload=useCallback(async()=>{
  const [p,t,m,s]=await Promise.all([
   getJSON("/api/admin/people?kind=people"),
   getJSON("/api/admin/ministries?kind=teams"),
   getJSON("/api/admin/ministries?kind=participation"),
   getJSON("/api/admin/ministries?kind=shifts")
  ]);
  setPeople(p as Person[]);setTeams(t as Team[]);setMembers(m as Member[]);setShifts(s as Shift[]);
 },[]);
 useEffect(()=>{
  let mounted=true;
  Promise.all([
   getJSON("/api/admin/people?kind=people"),
   getJSON("/api/admin/ministries?kind=teams"),
   getJSON("/api/admin/ministries?kind=participation"),
   getJSON("/api/admin/ministries?kind=shifts")
  ]).then(([p,t,m,s])=>{if(!mounted)return;setPeople(p);setTeams(t);setMembers(m);setShifts(s);})
  .catch(e=>{if(mounted)setError(e instanceof Error?e.message:"Unable to load volunteer schedule.");})
  .finally(()=>{if(mounted)setLoading(false)});
  return()=>{mounted=false};
 },[]);

 const participants=useMemo(()=>members.filter(m=>m.status==="active"&&people.some(p=>p.id===m.person_id&&!p.archived)&&teams.some(t=>t.id===m.team_id&&t.active)).sort((a,b)=>{
  const p=(m:Member)=>people.find(x=>x.id===m.person_id);
  const n=(m:Member)=>(p(m)?.last_name||"")+" "+(p(m)?.first_name||"");
  return n(a).localeCompare(n(b));
 }),[members,people,teams]);
 const entries=useMemo(()=>{
  const result:Entry[]=[];
  for(const shift of shifts){
   const member=members.find(m=>m.id===shift.participation_id);
   if(!member)continue;
   const person=people.find(p=>p.id===member.person_id);
   const team=teams.find(t=>t.id===member.team_id);
   if(!person||!team||(!showCancelled&&(shift.status==="cancelled"||shift.status==="declined")))continue;
   if(teamFilter!=="all"&&team.id!==teamFilter)continue;
   const day=easternDay(shift.starts_at);
   if(day<dayKey(year,month,1)||day>dayKey(year,month,days))continue;
   result.push({shift,person,team,member,day,time:easternTime(shift.starts_at)});
  }
  return result.sort((a,b)=>a.shift.starts_at.localeCompare(b.shift.starts_at)||a.person.last_name.localeCompare(b.person.last_name));
 },[shifts,members,people,teams,teamFilter,showCancelled,year,month,days]);
 const grouped=useMemo(()=>{
  const map=new Map<string,Entry[]>();
  for(const item of entries)map.set(item.day,[...(map.get(item.day)||[]),item]);
  return map;
 },[entries]);
 const rosterEntries=useMemo(()=>entries.filter(e=>e.day===rosterDay),[entries,rosterDay]);
 const rosterGroups=useMemo(()=>{
  const groups=new Map<string,Entry[]>();
  for(const entry of rosterEntries)groups.set(entry.team.name,[...(groups.get(entry.team.name)||[]),entry]);
  return [...groups.entries()].sort((a,b)=>a[0].localeCompare(b[0]));
 },[rosterEntries]);
 const rosterLabel=new Date(rosterDay+"T12:00:00Z").toLocaleDateString("en-US",{timeZone:"UTC",weekday:"long",month:"long",day:"numeric",year:"numeric"});
 const memberLabel=(m:Member)=>{
  const person=people.find(p=>p.id===m.person_id);
  const team=teams.find(t=>t.id===m.team_id);
  return (person?person.first_name+" "+person.last_name:"Unknown person")+" — "+(team?.name||"Unknown ministry")+(m.team_role&&m.team_role!=="volunteer"?" ("+m.team_role+")":"");
 };
 const pendingCount=entries.filter(e=>e.shift.status==="assigned").length;
 const confirmedCount=entries.filter(e=>e.shift.status==="confirmed").length;
 function chooseDay(date:string){setEditing(null);setForm(emptyForm(date));setSelectedDay(date);setError("");setNotice("");}
 function edit(entry:Entry){
  setEditing(entry.shift.id);
  setForm({participation_id:entry.shift.participation_id,date:entry.day,time:entry.time,
   minutes:String(Math.max(1,Math.round((Date.parse(entry.shift.ends_at)-Date.parse(entry.shift.starts_at))/60000))),
   location:entry.shift.location,status:entry.shift.status as ShiftStatus});
  setSelectedDay(entry.day);setError("");setNotice("");
 }
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setError("");setNotice("");
  if(busy)return;
  if(!form.participation_id||!participants.some(p=>p.id===form.participation_id)){setError("Choose an active volunteer in an active ministry team.");return;}
  const start=utcFromEastern(form.date,form.time),minutes=Number(form.minutes);
  if(!Number.isFinite(start.getTime())||!Number.isFinite(minutes)||minutes<15||minutes>720){setError("Choose a valid date, time, and duration.");return;}
  const end=new Date(start.getTime()+minutes*60000);
  if(easternDay(start.toISOString())!==form.date||easternTime(start.toISOString())!==form.time){setError("This time is not valid in Eastern Time. Choose another time.");return;}
  const person=members.find(m=>m.id===form.participation_id)?.person_id;
  const conflict=shifts.some(s=>s.id!==editing&&s.status!=="cancelled"&&s.status!=="declined"&&
   members.find(m=>m.id===s.participation_id)?.person_id===person&&
   Date.parse(s.starts_at)<end.getTime()&&Date.parse(s.ends_at)>start.getTime());
  if(conflict){setError("This volunteer is already scheduled during that time. Adjust the assignment to avoid double-booking.");return;}
  setBusy(true);
  try{
   const payload={participation_id:form.participation_id,starts_at:start.toISOString(),ends_at:end.toISOString(),location:form.location,status:form.status};
   await getJSON("/api/admin/ministries?kind=shifts"+(editing?"&id="+editing:""),{method:editing?"PATCH":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
   await reload();setNotice(editing?"Assignment updated.":"Volunteer added to schedule.");setEditing(null);setSelectedDay(null);
  }catch(e){setError(e instanceof Error?e.message:"Unable to save assignment.")}
  finally{setBusy(false);}
 }
 async function changeStatus(entry:Entry,status:ShiftStatus){
  setBusy(true);setError("");setNotice("");
  try{
   const s=entry.shift;
   await getJSON("/api/admin/ministries?kind=shifts&id="+s.id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({participation_id:s.participation_id,starts_at:s.starts_at,ends_at:s.ends_at,location:s.location,status})});
   await reload();setNotice("Assignment updated.");
  }catch(e){setError(e instanceof Error?e.message:"Could not update assignment.");}
  finally{setBusy(false);}
 }
 function exportPDF(){
  if(view==="roster"&&!rosterEntries.length){setError("No assignments on the selected service date. Choose a date with volunteers.");return;}
  if(view==="calendar"&&!entries.length){setError("No scheduled volunteers are visible for this month. Select a month or ministry with assignments first.");return;}
  setError("");window.print();
 }
 function changeMonth(offset:number){
  const next=monthIndex+offset,y=Math.floor(next/12),m=((next%12)+12)%12;
  setMonthIndex(next);setRosterDay(dayKey(y,m,1));setSelectedDay(null);setEditing(null);setNotice("");setError("");
 }
 return <div className="church-admin-wrap volunteer-planner">
  <header className="church-admin-header volunteer-planner-screen"><p className="eyebrow dark">SALT &amp; LIGHT CHURCH OFFICE · VOLUNTEERS</p><h1>Monthly Volunteer Planner</h1>
   <p>Plan months ahead, assign active volunteers to their ministries, and print ministry calendars or full Sunday service rosters.</p>
  </header>
  <div className="church-admin-toolbar volunteer-planner-screen">
   <Link href="/admin/ministries">← Ministries &amp; Scheduling</Link>
   <Link href="/admin/people">People Directory</Link>
   <button type="button" disabled={busy||loading} onClick={()=>{void reload().then(()=>setNotice("Schedule refreshed.")).catch(e=>setError(String(e)));}}>Refresh</button>
  </div>
  {error&&<p className="church-admin-error volunteer-planner-screen" role="alert">{error}</p>}
  {notice&&<p className="church-admin-notice volunteer-planner-screen" role="status">{notice}</p>}
  {loading?<section className="church-admin-panel volunteer-planner-screen"><p role="status">Loading ministry assignments…</p></section>:<>
   <section className="church-admin-panel volunteer-planner-controls volunteer-planner-screen">
    <div className="volunteer-planner-month-controls">
     <button type="button" aria-label="Previous month" onClick={()=>changeMonth(-1)}>‹</button>
     <h2 aria-live="polite">{monthLabel}</h2>
     <button type="button" aria-label="Next month" onClick={()=>changeMonth(1)}>›</button>
     <button type="button" onClick={()=>{const now=new Date(),y=zonePart(now,"year"),m=zonePart(now,"month")-1;setMonthIndex(y*12+m);setRosterDay(dayKey(y,m,zonePart(now,"day")));}}>This month</button>
    </div>
    <div className="volunteer-planner-view-tabs" role="group" aria-label="Schedule view">
     <button type="button" aria-pressed={view==="calendar"} onClick={()=>setView("calendar")}>Monthly calendar</button>
     <button type="button" aria-pressed={view==="roster"} onClick={()=>setView("roster")}>Service roster</button>
    </div>
    <div className="volunteer-planner-actions">
     <label>Ministry
      <select value={teamFilter} onChange={e=>setTeamFilter(e.target.value)}>
       <option value="all">All ministries</option>
       {teams.filter(t=>t.active).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
     </label>
     {view==="calendar"&&<label>Calendar detail<select value={effectiveDisplay} disabled={teamFilter!=="all"} onChange={e=>setDisplayMode(e.target.value as "counts"|"names")}>
      <option value="counts">Ministry counts</option><option value="names">Full volunteer names</option>
     </select></label>}
     {view==="roster"&&<label>Service date<input type="date" min={dayKey(year,month,1)} max={dayKey(year,month,days)} value={rosterDay} onChange={e=>setRosterDay(e.target.value)}/></label>}
     <label className="volunteer-planner-check"><input type="checkbox" checked={showCancelled} onChange={e=>setShowCancelled(e.target.checked)}/> Include cancelled shifts</label>
     <button type="button" onClick={()=>{setSelectedDay(null);setShowDetails(v=>!v);}}>{showDetails?"Hide assignment list":"Show assignment list"}</button>
     <button type="button" className="volunteer-planner-export" onClick={exportPDF}>Export PDF / Print</button>
    </div>
    <p className="volunteer-planner-summary">{entries.length} assignments this month · {confirmedCount} confirmed · {pendingCount} awaiting confirmation · All times Eastern</p>
   </section>
   <div className="volunteer-planner-print-header"><div className="volunteer-planner-print-brand">SALT &amp; LIGHT CHURCH</div><h1>{view==="calendar"?monthLabel+" Volunteer Schedule":rosterLabel+" Service Roster"}</h1><p>{teamFilter==="all"?"All ministries":teams.find(t=>t.id===teamFilter)?.name||"Ministry"} · Times Eastern</p></div>
   {view==="calendar"&&<section className="volunteer-planner-calendar" aria-label={monthLabel+" volunteer schedule"}>
    <div className="volunteer-planner-weekdays">{weekdays.map(d=><div key={d}>{d}</div>)}</div>
    <div className="volunteer-planner-grid" style={{"--planner-weeks":weeks} as CSSProperties}>
    {Array.from({length:weeks*7},(_,i)=>{
     const day=i-firstWeekday+1,outside=day<1||day>days;
     const key=outside?"":dayKey(year,month,day);
     const dayEntries=outside?[]:grouped.get(key)||[];
     return <div key={i} className={"volunteer-planner-day"+(outside?" is-outside":"")+(selectedDay===key?" is-selected":"")} data-day={key||undefined}>
      {!outside&&<>
       <div className="volunteer-planner-day-top"><button type="button" className="volunteer-planner-day-link" title={"View roster for "+key} onClick={()=>{setRosterDay(key);setView("roster")}}>{day}</button>
        <button className="volunteer-planner-add volunteer-planner-screen" type="button" aria-label={"Schedule volunteer on "+key} onClick={()=>chooseDay(key)}>+ Add</button>
       </div>
       <div className="volunteer-planner-day-entries">
        {effectiveDisplay==="counts"?
         [...new Map<string,Team>(dayEntries.map(e=>[e.team.id,e.team])).values()].sort((a,b)=>a.name.localeCompare(b.name)).map(team=>{
          const count=dayEntries.filter(e=>e.team.id===team.id).length;
          return <button key={team.id} type="button" className="volunteer-planner-entry volunteer-planner-count" onClick={()=>{setRosterDay(key);setView("roster")}}>
           <strong>{team.name}</strong><small>{count} {count===1?"assignment":"assignments"}</small></button>;
         }):
         dayEntries.map(entry=><button key={entry.shift.id} type="button" className={"volunteer-planner-entry status-"+entry.shift.status} onClick={()=>edit(entry)}
           title={memberLabel(entry.member)+" — "+friendlyTime(entry.shift.starts_at)+" — "+entry.shift.status}>
         <span className="volunteer-planner-entry-time">{friendlyTime(entry.shift.starts_at)}</span>
         <strong>{entry.person.first_name} {entry.person.last_name}</strong>
         <small>{entry.team.name}</small>
        </button>)}
       </div>
      </>}
     </div>;
    })}
    </div>
   </section>}
   {view==="roster"&&<section className="volunteer-planner-roster" aria-label={rosterLabel+" service roster"}>
    <div className="volunteer-planner-roster-heading volunteer-planner-screen"><h2>{rosterLabel}</h2><p>{rosterEntries.length} assignments</p></div>
    {rosterGroups.length===0?<p>No volunteers scheduled for this date and filter.</p>:rosterGroups.map(([name,items])=><div className="volunteer-planner-roster-group" key={name}>
     <h3>{name} <span>{items.length}</span></h3>
     <table><thead><tr><th>Volunteer</th><th>Role</th><th>Time</th><th>Location</th><th>Status</th></tr></thead><tbody>
      {items.map(entry=><tr key={entry.shift.id}><td>{entry.person.first_name} {entry.person.last_name}</td><td>{entry.member.team_role||"Volunteer"}</td>
       <td>{friendlyTime(entry.shift.starts_at)} – {friendlyTime(entry.shift.ends_at)}</td><td>{entry.shift.location||"—"}</td><td>{entry.shift.status}</td></tr>)}
     </tbody></table>
    </div>)}
   </section>}
   <div className="volunteer-planner-print-footer">Prepared by Salt &amp; Light Church Office · Please confirm any schedule changes with your ministry coordinator.</div>
   {selectedDay&&<section className="church-admin-panel volunteer-planner-editor volunteer-planner-screen">
    <div className="volunteer-planner-edit-header"><div><p className="eyebrow dark">VOLUNTEER ASSIGNMENT</p><h2>{editing?"Edit assignment":"Schedule a volunteer"}</h2><p>{new Date(form.date+"T12:00:00Z").toLocaleDateString("en-US",{timeZone:"UTC",weekday:"long",month:"long",day:"numeric",year:"numeric"})}</p></div><button type="button" onClick={()=>{setSelectedDay(null);setEditing(null);}}>Close</button></div>
    <form className="church-event-form" onSubmit={save}>
     <label>Volunteer and ministry<select required value={form.participation_id} disabled={Boolean(editing)} onChange={e=>setForm({...form,participation_id:e.target.value})}>
      <option value="">Select an active ministry participant…</option>
      {participants.filter(m=>teamFilter==="all"||m.team_id===teamFilter).map(m=><option value={m.id} key={m.id}>{memberLabel(m)}</option>)}
      {editing&&form.participation_id&&!participants.some(m=>m.id===form.participation_id)&&<option value={form.participation_id}>Previously assigned participant</option>}
     </select></label>
     <div className="volunteer-planner-form-grid">
      <label>Date<input type="date" required value={form.date} onChange={e=>setForm({...form,date:e.target.value})}/></label>
      <label>Start time (Eastern)<input type="time" required value={form.time} onChange={e=>setForm({...form,time:e.target.value})}/></label>
      <label>Duration<select value={form.minutes} onChange={e=>setForm({...form,minutes:e.target.value})}>
       {[30,45,60,90,120,150,180,240,360].map(n=><option key={n} value={n}>{n>=60?n/60+" hour"+(n===60?"":"s"):n+" minutes"}</option>)}
       {![30,45,60,90,120,150,180,240,360].includes(Number(form.minutes))&&<option value={form.minutes}>{form.minutes} minutes</option>}
      </select></label>
      <label>Status<select value={form.status} onChange={e=>setForm({...form,status:e.target.value as ShiftStatus})}>
       <option value="assigned">Assigned</option><option value="confirmed">Confirmed</option><option value="declined">Declined</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option>
      </select></label>
     </div>
     <label>Room or location (optional)<input maxLength={120} value={form.location} onChange={e=>setForm({...form,location:e.target.value})} placeholder="Sanctuary, Kid Zone, Fellowship Hall…"/></label>
     <p className="church-form-hint">Only active ministry participants can be added. Scheduling is not approval to serve; verify background-check requirements and availability before confirming assignments.</p>
     <button className="salt-button salt-button--dark" type="submit" disabled={busy}>{busy?"Saving…":editing?"Update assignment":"Add to calendar"}</button>
    </form>
   </section>}
   {showDetails&&<section className="church-admin-panel volunteer-planner-assignment-list volunteer-planner-screen">
    <h2>Assignments in {monthLabel}</h2>
    {entries.length===0?<p>No assignments for this month and filter. Select a date above to begin planning.</p>:
    <div className="church-admin-bulletin-list">{entries.map(entry=><div className="church-admin-bulletin-row" key={entry.shift.id}>
     <div><strong>{entry.person.first_name} {entry.person.last_name}</strong><p>{entry.team.name} · {entry.day} · {friendlyTime(entry.shift.starts_at)} · {entry.shift.location||"No room set"}</p><small>{entry.shift.status}</small></div>
     <div className="volunteer-planner-row-actions">
      <button type="button" disabled={busy} onClick={()=>edit(entry)}>Edit</button>
      {entry.shift.status!=="cancelled"&&<button type="button" disabled={busy} onClick={()=>{if(window.confirm("Cancel this scheduled shift for "+entry.person.first_name+" "+entry.person.last_name+"?"))void changeStatus(entry,"cancelled");}}>Cancel</button>}
      {entry.shift.status==="assigned"&&<button type="button" disabled={busy} onClick={()=>void changeStatus(entry,"confirmed")}>Confirm</button>}
     </div>
    </div>)}</div>}
   </section>}
   <p className="church-form-hint volunteer-planner-screen">For ministry handouts, select a ministry and print its named monthly calendar. For a full Sunday list, choose Service roster and a date. Use Export PDF / Print then Save as PDF. Private contacts and clearances are never printed.</p>
  </>}
 </div>;
}

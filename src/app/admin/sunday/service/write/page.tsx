"use client";
import Link from "next/link";
import {useCallback,useEffect,useMemo,useRef,useState,type CSSProperties} from "react";
import {longDate,nextSunday} from "@/lib/bulletins";
import {recommendPassages} from "@/lib/sermon-scripture-study";
import {SermonFormattedText} from "@/components/sermons/sermon-formatted-text";
import type {SundayService} from "@/lib/sunday-services";
import "./page.css";

type Manuscript={sunday_date:string;content:string;updated_at:string};
type Revision={id:string;content:string;reason:string;created_at:string};
type SaveState="loading"|"saved"|"unsaved"|"saving"|"error"|"conflict";
const words=(text:string)=>text.trim()?text.trim().split(/\s+/).length:0;
function printDate(date:string){try{return longDate(date)}catch{return date}}
export default function SermonWritingStudio(){
 const [date,setDate]=useState(nextSunday());
 const [content,setContent]=useState("");
 const [service,setService]=useState<SundayService|null>(null);
 const [state,setState]=useState<SaveState>("loading"),[error,setError]=useState("");
 const [version,setVersion]=useState<string|null>(null);
 const [revisions,setRevisions]=useState<Revision[]>([]);
 const [mode,setMode]=useState<"write"|"preview"|"pulpit">("write");
 const [historyOpen,setHistoryOpen]=useState(false);
 const [fontSize,setFontSize]=useState(24);
 const [printSizing,setPrintSizing]=useState<"auto"|"standard"|"large">("auto");
 const [retry,setRetry]=useState(0);
 const [focus,setFocus]=useState(false);
 const [topic,setTopic]=useState("");
 const contentRef=useRef(content),versionRef=useRef(version),stateRef=useRef(state),savingRef=useRef(false),dateRef=useRef(date);
 const editorRef=useRef<HTMLTextAreaElement|null>(null);
 const [loaded,setLoaded]=useState(false);
 const wordCount=useMemo(()=>words(content),[content]);
 const minutes=Math.max(1,Math.ceil(wordCount/130));
 // Print density is estimated from words and section headings. The browser remains
 // free to flow longer manuscripts onto new sheets rather than clipping content.
 const headingCount=useMemo(()=>content.split("\\n").filter(line=>/^\\s{0,3}#{1,6}\\s/.test(line)).length,[content]);
 const effectiveWords=wordCount+headingCount*20;
 const estimatedPages=Math.max(1,Math.ceil(effectiveWords/510));
 const density=effectiveWords/estimatedPages;
 const autoPrintSize=density>455?12:density>400?13:14;
 const printFontSize=printSizing==="large"?16:printSizing==="standard"?14:autoPrintSize;
 const printStyle={"--sermon-print-size":printFontSize+"pt"} as CSSProperties;
 const research=useMemo(()=>recommendPassages(service?.scripture||"",topic||service?.sermon_big_idea||service?.sermon_title||""),[service,topic]);
 const update=(text:string)=>{contentRef.current=text;setContent(text);setState("unsaved");stateRef.current="unsaved";setError("");};
 const loadRevisions=useCallback(async(day:string)=>{
  try{const res=await fetch("/api/admin/sermon-revisions?date="+encodeURIComponent(day),{cache:"no-store"});if(!res.ok)throw new Error("Revision history unavailable.");const rows=await res.json() as Revision[];if(dateRef.current===day)setRevisions(rows);}
  catch{if(dateRef.current===day)setRevisions([]);}
 },[]);
 useEffect(()=>{const params=new URLSearchParams(window.location.search),requested=params.get("date");if(requested&&/^\d{4}-\d{2}-\d{2}$/.test(requested))void Promise.resolve().then(()=>setDate(requested));},[]);
 useEffect(()=>{let canceled=false;dateRef.current=date;
  void Promise.resolve().then(async()=>{setLoaded(false);setState("loading");setError("");
   try{const [m,s]=await Promise.all([fetch("/api/admin/sermon-manuscripts?date="+encodeURIComponent(date),{cache:"no-store"}),fetch("/api/admin/sunday-services?date="+encodeURIComponent(date),{cache:"no-store"})]);
    if(!m.ok||!s.ok)throw new Error(m.status===401||s.status===401?"Sign in to Church Office to edit manuscripts.":"Unable to load sermon workspace.");
    const manuscript=await m.json() as Manuscript|null,services=await s.json() as SundayService[];
    if(canceled)return;
    const initial=manuscript?.content||"";
    contentRef.current=initial;setContent(initial);setService(services[0]||null);setVersion(manuscript?.updated_at||null);versionRef.current=manuscript?.updated_at||null;
    setState("saved");stateRef.current="saved";setLoaded(true);void loadRevisions(date);
   }catch(e){if(!canceled){setState("error");stateRef.current="error";setError(e instanceof Error?e.message:"Unable to load sermon.");}}
  });return()=>{canceled=true;};
 },[date,loadRevisions]);
 const persist=useCallback(async()=>{
  if(savingRef.current||!loaded||stateRef.current==="conflict"||stateRef.current==="error")return;
  const day=dateRef.current,text=contentRef.current,expected=versionRef.current;
  savingRef.current=true;setState("saving");stateRef.current="saving";
  try{const res=await fetch("/api/admin/sermon-manuscripts",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({sunday_date:day,content:text,expected_updated_at:expected})});
   const body=await res.json() as (Manuscript&{error?:string});
   if(!res.ok){if(res.status===409){setState("conflict");stateRef.current="conflict";throw new Error(body.error||"A newer version exists. Your text remains here; export a copy before reloading.");}throw new Error(body.error||"Autosave failed.");}
   if(dateRef.current!==day)return;
   versionRef.current=body.updated_at;setVersion(body.updated_at);
   if(contentRef.current===text){setState("saved");stateRef.current="saved";setError("");}
   else{setState("unsaved");stateRef.current="unsaved";}
   void loadRevisions(day);
  }catch(e){if(dateRef.current===day){if(stateRef.current!=="conflict"){setState("error");stateRef.current="error";}setError(e instanceof Error?e.message:"Autosave failed. Export your draft before leaving.");}}
  finally{savingRef.current=false;if(dateRef.current===day&&stateRef.current==="unsaved")setRetry(v=>v+1);}
 },[loaded,loadRevisions]);
 useEffect(()=>{if(!loaded||state!=="unsaved")return;const timer=setTimeout(()=>void persist(),1400);return()=>clearTimeout(timer);},[content,loaded,persist,retry,state]);
 useEffect(()=>{const warn=(event:BeforeUnloadEvent)=>{if(["unsaved","saving","error","conflict"].includes(stateRef.current)){event.preventDefault();event.returnValue="";}};window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);},[]);
 const exportText=()=>{const blob=new Blob([content],{type:"text/plain;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="sermon-"+date+".txt";a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);};
 const appendReference=(reference:string)=>{if(mode!=="write")setMode("write");const editor=editorRef.current;const at=editor?.selectionStart??content.length;const addition="\n\nScripture to consider: "+reference+"\n";update(content.slice(0,at)+addition+content.slice(at));editor?.focus();};
 const checkpoint=async()=>{if(stateRef.current!=="saved"){setError("Save your current manuscript before creating a checkpoint.");return;}if(!versionRef.current){setError("Write and save a manuscript first.");return;}
  const res=await fetch("/api/admin/sermon-revisions",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sunday_date:date,content:contentRef.current})});
  if(res.ok){void loadRevisions(date);setError("");}else setError("Unable to create checkpoint.");};
 const restore=(rev:Revision)=>{if(!window.confirm("Restore this version into the editor? Your current saved copy remains in history only if a checkpoint was made."))return;update(rev.content);setHistoryOpen(false);};
 const leaveHref="/admin/sunday/service?date="+encodeURIComponent(date);
 return <main style={printStyle} className={"church-admin-page manuscript-studio"+(focus?" is-focused":"")+(mode==="pulpit"?" is-pulpit":"")}>
  <header className="manuscript-header manuscript-no-print"><div><p className="service-kicker">SALT &amp; LIGHT / SERMON PREPARATION</p><h1>Writing Studio</h1><p>{printDate(date)} · {service?.sermon_title||"Untitled message"}</p></div>
   <div className="manuscript-actions"><span className={"manuscript-save-state is-"+state} role="status">{({loading:"Loading…",saving:"Saving…",saved:"All changes saved",unsaved:"Unsaved changes",error:"Save needs attention",conflict:"Conflicting edits"} as const)[state]}</span><Link href={leaveHref} className="service-secondary">Service planning</Link><button type="button" className="service-secondary" onClick={exportText}>Export text</button><label className="manuscript-print-setting">Print layout <select aria-label="Printed sermon font size" value={printSizing} onChange={e=>setPrintSizing(e.target.value as "auto"|"standard"|"large")}><option value="auto">Auto-fit ({autoPrintSize} pt)</option><option value="standard">Standard (14 pt)</option><option value="large">Large print (16 pt)</option></select></label><button type="button" className="service-secondary" onClick={()=>window.print()}>Print / PDF</button></div>
  </header>
  {error&&<div className="service-message service-message-error manuscript-no-print" role="alert">{error} <button type="button" onClick={exportText}>Export draft</button> {state==="error"&&loaded&&<button type="button" onClick={()=>{setState("unsaved");stateRef.current="unsaved";setRetry(x=>x+1);setError("");}}>Retry save</button>}</div>}
  <div className="manuscript-topline manuscript-no-print"><div className="manuscript-switch"><button type="button" aria-pressed={mode==="write"} onClick={()=>setMode("write")}>Write</button><button type="button" aria-pressed={mode==="preview"} onClick={()=>setMode("preview")}>Formatted preview</button><button type="button" aria-pressed={mode==="pulpit"} onClick={()=>setMode("pulpit")}>Pulpit view</button></div>
   <div className="manuscript-meta"><span>{wordCount.toLocaleString()} words</span><span>~{minutes} min at 130 wpm</span><button type="button" onClick={()=>setFocus(v=>!v)}>{focus?"Show research":"Focus writing"}</button><button type="button" aria-expanded={historyOpen} onClick={()=>setHistoryOpen(v=>!v)}>Version history</button></div>
  </div>
  {state==="loading"?<section className="manuscript-paper">Loading sermon…</section>:<div className="manuscript-layout">
    <section className="manuscript-paper">
     <div className="manuscript-page-heading"><p className="service-kicker">SERMON MANUSCRIPT</p><h2>{service?.sermon_title||"Untitled Message"}</h2><p>{service?.scripture||"Add a primary Scripture in Service planning"} · {printDate(date)}</p></div>
     {mode==="write"?<textarea ref={editorRef} aria-label="Sermon manuscript" spellCheck rows={25} value={content} onChange={e=>update(e.target.value)} placeholder={"Begin your sermon here…\n\nIntroduction\n\nMain teaching points\n\nApplication\n\nClosing prayer"} maxLength={100000} disabled={!loaded||state==="conflict"||state==="error"} className="manuscript-editor"/>:mode==="preview"?<div className="manuscript-preview"><SermonFormattedText content={content}/></div>:<div className="manuscript-pulpit" style={{fontSize}}><div className="manuscript-pulpit-controls manuscript-no-print"><button type="button" onClick={()=>setFontSize(v=>Math.max(18,v-2))} aria-label="Decrease font size">A−</button><button type="button" onClick={()=>setFontSize(v=>Math.min(44,v+2))} aria-label="Increase font size">A+</button></div><div className="manuscript-pulpit-content"><SermonFormattedText content={content}/></div></div>}
     <div className="manuscript-print-only"><SermonFormattedText content={content}/></div>
    </section>
    {!focus&&<aside className="manuscript-research manuscript-no-print">
     <section className="service-card"><p className="service-kicker">RESEARCH DESK</p><h2>Scripture connections</h2><p className="service-helper">Use your physical NLT Bible to read passages in context. This workspace recommends references, not translated text.</p>
      <label className="service-field">Explore a topic<input value={topic} maxLength={250} onChange={e=>setTopic(e.target.value)} placeholder="e.g. trusting God"/></label>
      {service?.scripture&&<div className="manuscript-primary"><strong>Primary passage</strong><p>{service.scripture}</p></div>}
      {research?<><p className="manuscript-research-theme">{research.theme}</p>{research.suggestions.map(item=><div className="manuscript-research-item" key={item.reference}><strong>{item.reference}</strong><span>{item.connection}</span><p>{item.reason}</p><button type="button" onClick={()=>appendReference(item.reference)} disabled={!loaded||state==="conflict"||state==="error"}>Insert reference into notes</button></div>)}</>:<p className="service-helper">Enter a supported passage or topic to see contextual study suggestions.</p>}
      <div className="manuscript-study-prompts"><h3>Context-check questions</h3><ul><li>Who was the original author addressing?</li><li>What happens immediately before and after this passage?</li><li>Is this teaching, poetry, narrative, prophecy, or another genre?</li><li>Does the proposed application follow from the passage?</li></ul></div><p className="service-helper">Suggestions are a starting point, not verified exegesis. Confirm meaning, audience, and context before preaching.</p>
     </section>
     <section className="service-card"><p className="service-kicker">MESSAGE OUTLINE</p><h2>Teaching points</h2>{service?.sermon_outline.length?service.sermon_outline.map((point,i)=><div className="manuscript-outline-reference" key={point.id}><strong>{i+1}. {point.heading}</strong><small>{point.scripture}</small></div>):<p className="service-helper">Add teaching points in Service planning to reference them here.</p>}</section>
    </aside>}
  </div>}
  {historyOpen&&<section className="service-card manuscript-history manuscript-no-print"><div className="manuscript-history-top"><div><p className="service-kicker">VERSION HISTORY</p><h2>Previous drafts</h2><p className="service-helper">Automatic snapshots are created at intervals as existing manuscripts change. Save a checkpoint before a major rewrite.</p></div><button type="button" className="service-secondary" onClick={()=>void checkpoint()} disabled={state!=="saved"}>Save checkpoint</button></div>
   {revisions.length===0?<p className="service-helper">No prior versions yet.</p>:revisions.map(rev=><div className="manuscript-revision" key={rev.id}><div><strong>{new Date(rev.created_at).toLocaleString()}</strong><span>{rev.reason} · {words(rev.content)} words</span></div><button type="button" className="service-secondary" onClick={()=>restore(rev)}>Restore into editor</button></div>)}
  </section>}
  <p className="manuscript-footer manuscript-no-print">Private Church Office workspace. Sermon drafts are not published to the church website or bulletin automatically.</p>
 </main>;
}

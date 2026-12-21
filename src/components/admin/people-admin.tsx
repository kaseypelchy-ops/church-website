"use client";
import Link from "next/link";
import {FormEvent,useCallback,useEffect,useMemo,useState} from "react";
import {useOfficeAccess} from "./use-office-access";
import {allowed} from "@/lib/church-office-access";
import {useRouter} from "next/navigation";
type Household={id:string;name:string;email:string;phone:string;address_line1:string;address_line2:string;city:string;state:string;postal_code:string;active:boolean};
type Person={id:string;household_id:string|null;first_name:string;last_name:string;email:string;phone:string;person_status:"visitor"|"regular"|"member"|"inactive";household_role:"primary"|"spouse"|"member"|"other";communication_opt_in:boolean;archived:boolean};
const emptyPerson={first_name:"",last_name:"",email:"",phone:"",household_id:null,person_status:"visitor",household_role:"other",communication_opt_in:false,archived:false} satisfies Omit<Person,"id">;
const emptyHousehold={name:"",email:"",phone:"",address_line1:"",address_line2:"",city:"",state:"",postal_code:"",active:true} satisfies Omit<Household,"id">;
async function api(url:string,options?:RequestInit){
 const response=await fetch(url,{...options,credentials:"same-origin",cache:"no-store"});
 const body=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(body.error||"Unable to process directory request.");
 return body;
}
export function PeopleAdmin(){
 const {access}=useOfficeAccess();const editable=allowed(access,"people_write");
 const router=useRouter();
 const [people,setPeople]=useState<Person[]>([]),[households,setHouseholds]=useState<Household[]>([]);
 const [state,setState]=useState<"loading"|"ready"|"unauthorized"|"error">("loading");
 const [tab,setTab]=useState<"people"|"households">("people");
 const [query,setQuery]=useState("");
 const [person,setPerson]=useState<Omit<Person,"id">>({...emptyPerson}),[household,setHousehold]=useState<Omit<Household,"id">>({...emptyHousehold});
 const [personId,setPersonId]=useState<string|null>(null),[householdId,setHouseholdId]=useState<string|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const refresh=useCallback(async()=>{
  const [a,b]=await Promise.all([api("/api/admin/people?kind=people"),api("/api/admin/people?kind=households")]);
  if(!Array.isArray(a)||!Array.isArray(b))throw new Error("Unexpected directory response.");
  setPeople(a);setHouseholds(b);
 },[]);
 useEffect(()=>{let mounted=true;
  Promise.all([api("/api/admin/people?kind=people"),api("/api/admin/people?kind=households")]).then(([a,b])=>{
   if(!mounted)return;setPeople(a);setHouseholds(b);setState("ready");
  }).catch((err)=>{if(!mounted)return;setState(err.message.includes("sign-in")?"unauthorized":"error");setError(err.message)});
  return()=>{mounted=false};
 },[]);
 const matches=useMemo(()=>people.filter(p=>[p.first_name,p.last_name,p.email,p.phone,households.find(h=>h.id===p.household_id)?.name].join(" ").toLowerCase().includes(query.toLowerCase())),[people,households,query]);
 const householdMatches=useMemo(()=>households.filter(h=>[h.name,h.email,h.phone,h.city].join(" ").toLowerCase().includes(query.toLowerCase())),[households,query]);
 const save=async(e:FormEvent<HTMLFormElement>,kind:"people"|"households")=>{
  e.preventDefault();setBusy(true);setError("");setNotice("");
  try{
   const id=kind==="people"?personId:householdId;
   const saved=await api("/api/admin/people?kind="+kind+(id?"&id="+encodeURIComponent(id):""),{method:id?"PATCH":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(kind==="people"?person:household)});
   if(kind==="households"&&!id&&saved?.id){router.push("/admin/households/"+encodeURIComponent(saved.id));return;}
   await refresh();
   if(kind==="people"){setPerson({...emptyPerson});setPersonId(null)}else{setHousehold({...emptyHousehold});setHouseholdId(null)}
   setNotice(id?"Record updated.":"Record created.");
  }catch(err){setError(err instanceof Error?err.message:"Save failed.");}
  finally{setBusy(false)}
 };
 const editPerson=(p:Person)=>{const {id,...data}=p;setPerson(data);setPersonId(id);setTab("people");setError("");setNotice("");window.scrollTo({top:0,behavior:"smooth"})};
 const editHousehold=(h:Household)=>{const {id,...data}=h;setHousehold(data);setHouseholdId(id);setTab("households");setError("");setNotice("");window.scrollTo({top:0,behavior:"smooth"})};
 return <div className="church-admin-wrap">
 <header className="church-admin-header"><p className="eyebrow dark">SALT &amp; LIGHT CHURCH OFFICE</p><h1>Members &amp; Households</h1>
 <p>Private church directory for adult members, visitors, and family connections. This information is not published to the website.</p></header>
 <div className="church-admin-toolbar"><Link href="/admin">← Church administration</Link>{editable&&<Link href="/admin/people/import">Import congregation CSV →</Link>}</div>
 {state==="loading"?<section className="church-admin-panel"><p role="status">Checking directory access…</p></section>:
 state==="unauthorized"?<section className="church-admin-panel"><h2>Administrator access required</h2><p>Sign in from Church Administration to manage the directory.</p><Link href="/admin">Church administration</Link></section>:
 state==="error"?<section className="church-admin-panel"><h2>Directory unavailable</h2><p role="alert">{error}</p></section>:<>
 <section className="church-admin-panel">
 <div className="church-admin-toolbar"><button type="button" onClick={()=>{setTab("people");setQuery("");setError("");setNotice("")}} aria-pressed={tab==="people"}>People ({people.filter(p=>!p.archived).length})</button>
 <button type="button" onClick={()=>{setTab("households");setQuery("");setError("");setNotice("")}} aria-pressed={tab==="households"}>Households ({households.filter(h=>h.active).length})</button></div>
 <p className="church-form-hint">Do not enter children&apos;s profiles, medical information, private counseling notes, or giving amounts in this directory.</p>
 </section>
 {editable&&(tab==="people"?<section className="church-admin-panel">
 <h2>{personId?"Edit person":"Add a person"}</h2><form className="church-event-form" onSubmit={e=>save(e,"people")}>
 <label>First name<input required maxLength={80} value={person.first_name} onChange={e=>setPerson({...person,first_name:e.target.value})}/></label>
 <label>Last name<input required maxLength={80} value={person.last_name} onChange={e=>setPerson({...person,last_name:e.target.value})}/></label>
 <label>Email<input type="email" maxLength={254} value={person.email} onChange={e=>setPerson({...person,email:e.target.value})}/></label>
 <label>Phone<input maxLength={40} value={person.phone} onChange={e=>setPerson({...person,phone:e.target.value})}/></label>
 <label>Church relationship<select value={person.person_status} onChange={e=>setPerson({...person,person_status:e.target.value as Person["person_status"]})}>
 <option value="visitor">Visitor</option><option value="regular">Regular attendee</option><option value="member">Member</option><option value="inactive">Inactive</option></select></label>
 <label>Household<select value={person.household_id??""} onChange={e=>setPerson({...person,household_id:e.target.value||null})}><option value="">Not assigned</option>
 {households.filter(h=>h.active||h.id===person.household_id).map(h=><option key={h.id} value={h.id}>{h.name}</option>)}</select></label>
 <label>Household role<select value={person.household_role} onChange={e=>setPerson({...person,household_role:e.target.value as Person["household_role"]})}>
 <option value="other">Other</option><option value="primary">Primary contact</option><option value="spouse">Spouse</option><option value="member">Household member</option></select></label>
 <label><input type="checkbox" checked={person.communication_opt_in} onChange={e=>setPerson({...person,communication_opt_in:e.target.checked})}/> Explicitly opted into church communications</label>
 <label><input type="checkbox" checked={person.archived} onChange={e=>setPerson({...person,archived:e.target.checked})}/> Archive person (hide from active directory)</label>
 <div className="church-admin-toolbar"><button type="submit" className="salt-button salt-button--dark" disabled={busy}>{busy?"Saving…":personId?"Update person":"Add person"}</button>
 {personId&&<button type="button" onClick={()=>{setPerson({...emptyPerson});setPersonId(null)}}>Cancel edit</button>}</div></form></section>:
 <section className="church-admin-panel"><h2>{householdId?"Edit household":"Add a household"}</h2>
 <form className="church-event-form" onSubmit={e=>save(e,"households")}>
 <label>Household name<input required minLength={2} maxLength={120} value={household.name} onChange={e=>setHousehold({...household,name:e.target.value})}/></label>
 <label>Shared email<input type="email" maxLength={254} value={household.email} onChange={e=>setHousehold({...household,email:e.target.value})}/></label>
 <label>Shared phone<input maxLength={40} value={household.phone} onChange={e=>setHousehold({...household,phone:e.target.value})}/></label>
 <label>Street address<input maxLength={180} value={household.address_line1} onChange={e=>setHousehold({...household,address_line1:e.target.value})}/></label>
 <label>Apartment / additional address<input maxLength={180} value={household.address_line2} onChange={e=>setHousehold({...household,address_line2:e.target.value})}/></label>
 <label>City<input maxLength={100} value={household.city} onChange={e=>setHousehold({...household,city:e.target.value})}/></label>
 <label>State<input maxLength={80} value={household.state} onChange={e=>setHousehold({...household,state:e.target.value})}/></label>
 <label>ZIP / postal code<input maxLength={20} value={household.postal_code} onChange={e=>setHousehold({...household,postal_code:e.target.value})}/></label>
 <label><input type="checkbox" checked={household.active} onChange={e=>setHousehold({...household,active:e.target.checked})}/> Active household</label>
 <div className="church-admin-toolbar"><button type="submit" className="salt-button salt-button--dark" disabled={busy}>{busy?"Saving…":householdId?"Update household":"Add household"}</button>
 {householdId&&<button type="button" onClick={()=>{setHousehold({...emptyHousehold});setHouseholdId(null)}}>Cancel edit</button>}</div></form></section>)}
 {notice&&<section className="church-admin-panel"><p role="status">{notice}</p></section>}
 {error&&<section className="church-admin-panel"><p role="alert">{error}</p></section>}
 <section className="church-admin-panel"><div className="church-admin-toolbar"><h2>{tab==="people"?"People directory":"Households"}</h2>
 <label>Search <input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Name, email or phone"/></label></div>
 {tab==="people"?matches.length===0?<p>No matching people yet.</p>:<div className="church-admin-bulletin-list">{matches.map(p=><article className="church-admin-bulletin-row" key={p.id}><div>
 <strong>{p.first_name} {p.last_name}</strong><p>{p.person_status}{p.archived?" · Archived":""}{p.household_id?" · "+(households.find(h=>h.id===p.household_id)?.name||"Household not found"):""}</p>
 <small>{[p.email,p.phone].filter(Boolean).join(" · ")||"No contact details"}</small></div>
 <div className="church-directory-row-actions"><Link href={"/admin/people/"+encodeURIComponent(p.id)}>View profile →</Link>{editable&&<button type="button" onClick={()=>editPerson(p)} aria-label={"Edit "+p.first_name+" "+p.last_name}>Edit</button>}</div></article>)}</div>:
 householdMatches.length===0?<p>No matching households yet.</p>:<div className="church-admin-bulletin-list">{householdMatches.map(h=><article className="church-admin-bulletin-row" key={h.id}><div>
 <strong>{h.name}</strong><p>{people.filter(p=>p.household_id===h.id&&!p.archived).length} active people{!h.active?" · Inactive":""}</p>
 <small>{[h.city,h.state,h.email,h.phone].filter(Boolean).join(" · ")||"No contact details"}</small></div>
 <div className="church-directory-row-actions"><Link href={"/admin/households/"+encodeURIComponent(h.id)}>Open household →</Link>{editable&&<button type="button" onClick={()=>editHousehold(h)} aria-label={"Edit "+h.name}>Edit</button>}</div></article>)}</div>}
 </section></>}
 </div>;
}

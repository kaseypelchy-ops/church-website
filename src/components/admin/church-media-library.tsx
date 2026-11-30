"use client";
import Image from "next/image";
import Link from "next/link";
import {FormEvent,useCallback,useEffect,useState} from "react";
import type {ChurchMedia} from "@/lib/church-media";
const maxBytes=4194304;
async function call(url:string,options?:RequestInit){const r=await fetch(url,{...options,credentials:"same-origin",cache:"no-store"});const data=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(data.error||"Request failed."),{status:r.status});return data;}
export function ChurchMediaLibrary(){
 const [items,setItems]=useState<ChurchMedia[]>([]),[ready,setReady]=useState(false),[authorized,setAuthorized]=useState(false),[busy,setBusy]=useState(false);
 const [file,setFile]=useState<File|null>(null),[credentials,setCredentials]=useState({email:"",password:""}),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const refresh=useCallback(async()=>{setError("");try{const list=await call("/api/admin/media") as ChurchMedia[];setItems(list);setAuthorized(true);}catch(e){setError(e instanceof Error?e.message:"Unable to refresh images.");throw e;}},[]);
 useEffect(()=>{let live=true;call("/api/admin/media").then((list:ChurchMedia[])=>{if(live){setItems(list);setAuthorized(true);}}).catch((e:Error & {status?:number})=>{if(!live)return;if(e.status===401){setAuthorized(false);}else{setAuthorized(true);setError(e.message||"Media Library unavailable.");}}).finally(()=>{if(live)setReady(true);});return()=>{live=false;};},[]);
 async function signIn(e:FormEvent){e.preventDefault();setBusy(true);setError("");try{await call("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(credentials)});setAuthorized(true);setCredentials({email:"",password:""});await refresh();}catch(e){setError(e instanceof Error?e.message:"Sign-in failed.");}finally{setBusy(false);}}
 async function upload(e:FormEvent){e.preventDefault();if(!file)return;if(file.size>maxBytes){setError("Maximum file size is 4 MB.");return;}setBusy(true);setError("");setNotice("");
 try{const data=new FormData();data.set("file",file);await call("/api/admin/media",{method:"POST",body:data});setFile(null);await refresh();setNotice("Image uploaded. You can now use it in announcements and bulletins.");}
 catch(e){setError(e instanceof Error?e.message:"Upload failed.");}finally{setBusy(false);}}
 async function remove(name:string){if(!window.confirm("Delete this image permanently? Any announcements or bulletins using it may display a broken image."))return;setBusy(true);setError("");
 try{await call("/api/admin/media/"+encodeURIComponent(name),{method:"DELETE"});await refresh();setNotice("Image deleted.");}catch(e){setError(e instanceof Error?e.message:"Deletion failed.");}finally{setBusy(false);}}
 return <div className="church-admin-wrap church-media-library"><div className="church-admin-header"><p className="eyebrow dark">CHURCH OFFICE</p><h1>Media Library</h1><p>Upload church-approved photographs and reuse them in bulletins and announcements.</p></div>
 {!ready?<p>Checking access…</p>:!authorized?<section className="church-admin-panel"><h2>Administrator sign in</h2><form className="church-event-form" onSubmit={signIn}><label>Email<input required type="email" autoComplete="username" value={credentials.email} onChange={e=>setCredentials({...credentials,email:e.target.value})}/></label><label>Password<input required type="password" autoComplete="current-password" value={credentials.password} onChange={e=>setCredentials({...credentials,password:e.target.value})}/></label><button className="salt-button salt-button--dark" disabled={busy}>Sign in</button></form></section>:<>
 <nav className="church-admin-toolbar"><Link href="/admin">Dashboard</Link><Link href="/admin/announcements">Announcements</Link><Link href="/admin/bulletins">Bulletin Studio</Link></nav>
 <section className="church-admin-panel"><h2>Upload an image</h2><p>JPEG, PNG or WebP, maximum 4 MB. Do not upload private or unapproved photos.</p>
 <form className="church-media-upload" onSubmit={upload}><label>Choose image<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setFile(e.target.files?.[0]??null)}/></label><button className="salt-button salt-button--dark" disabled={busy||!file} type="submit">{busy?"Uploading…":"Upload image"}</button></form></section>
 <section className="church-admin-panel"><div className="church-admin-toolbar"><h2>Saved images ({items.length})</h2><button type="button" onClick={()=>void refresh()}>Refresh</button></div>
 {items.length===0?<p>No saved images yet.</p>:<div className="church-media-grid">{items.map(item=><article key={item.name} className="church-media-tile"><div className="church-media-thumb"><Image unoptimized src={item.url} alt="Church media image" width={480} height={300}/></div><small>{item.created_at?new Date(item.created_at).toLocaleDateString():"Saved image"}</small>
 <div className="church-media-actions"><a href={item.url} rel="noopener noreferrer" target="_blank">View</a><button type="button" onClick={()=>void navigator.clipboard.writeText(item.url).then(()=>setNotice("Image URL copied."),()=>setError("Copy failed."))}>Copy URL</button><button type="button" disabled={busy} onClick={()=>void remove(item.name)}>Delete</button></div></article>)}</div>}
 <p className="church-form-hint">Newest 100 images shown. Deleting a referenced image can break older bulletins.</p></section></>}
 {error&&<p role="alert" className="church-admin-error">{error}</p>}{notice&&<p role="status" className="church-admin-notice">{notice}</p>}
 </div>;
}

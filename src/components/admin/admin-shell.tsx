"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {useState} from "react";
import {workspaces} from "@/lib/church-office-workspaces";
import {useChurchWorkspace,WorkspacePicker} from "@/components/admin/workspace-picker";
import {useOfficeAccess} from "./use-office-access";
import {canOpen,roleLabel} from "@/lib/church-office-access";
import type {ReactNode} from "react";

import {officeDestinations,officeCategories,officeVisible} from "@/lib/church-office-navigation";
export function AdminShell({children}:{children:ReactNode}){
 const pathname=usePathname();
 const {access,loading}=useOfficeAccess();
 const workspacePreference=useChurchWorkspace(pathname!=="/admin");
 const [allTools,setAllTools]=useState(false);
 const [navSearch,setNavSearch]=useState("");
 const allowed=workspaces[workspacePreference.workspace].navigation as readonly string[];
 const needle=navSearch.trim().toLowerCase();
 const visibleRoutes=officeDestinations.filter(r=>canOpen(access,r.href)&&(allTools||officeVisible(r,allowed)||(access?.role!=="system_admin"||!!access.additional_roles?.length))&&(!needle||(r.name+" "+r.description+" "+r.keywords).toLowerCase().includes(needle)));
 const isGiving=pathname==="/admin/giving";
 const active=officeDestinations.find(r=>r.href===(pathname==="/admin/bulletins"?"/admin/sunday":pathname)||r.href!=="/admin"&&pathname.startsWith(r.href+"/"));
 const title=pathname==="/admin/bulletins"?"Sunday Publishing / Bulletin Editor":isGiving?"Giving & Donations":pathname.startsWith("/admin/households/")?"Household Profile":pathname.startsWith("/admin/people/")?"Person Profile":active?.name||"Church Office";
 return <div className="church-backoffice-shell">
  <aside className="church-backoffice-sidebar" aria-label="Church Office sections">
   <Link href="/admin" className="church-backoffice-brand">
    <span className="church-backoffice-brandmark">
     <svg viewBox="0 0 512 512" role="img" aria-label="Salt & Light Church logo" xmlns="http://www.w3.org/2000/svg">
      <path d="M92 315 C70 275 62 231 69 188 C82 109 151 50 235 42 C331 33 420 95 444 187 C456 231 451 276 428 316" fill="none" stroke="#D7AA4A" strokeWidth="18" strokeLinecap="round"/>
      <path d="M228 102 H284 V204 H383 L367 234 H284 V334 L256 363 L228 334 V234 H129 L145 204 H228 Z" fill="#F5F0E6"/>
      <path d="M273 246 C301 273 316 300 309 330 C303 358 280 376 270 399 C257 430 268 454 286 476 C241 458 215 424 220 385 C225 346 259 325 269 296 C275 279 274 262 273 246 Z" fill="#E5C77C"/>
      <path d="M310 295 C333 319 341 345 333 371 C324 400 297 417 289 444 C284 461 289 477 298 491 C268 475 249 451 251 421 C253 392 274 373 286 350 C297 331 303 313 310 295 Z" fill="#D7AA4A"/>
      <path d="M96 424 C156 396 213 393 256 411 C299 393 356 396 416 424" fill="none" stroke="#F5F0E6" strokeWidth="12" strokeLinecap="round"/>
     </svg>
    </span>
    <span><strong>Church Office</strong><small>Salt &amp; Light Church</small></span>
   </Link>
   {access&&<div className="church-backoffice-view"><small>{roleLabel(access)}</small><WorkspacePicker compact workspace={workspacePreference.workspace} onChange={workspacePreference.choose} saving={workspacePreference.saving}/>{workspacePreference.error&&<small role="alert">{workspacePreference.error}</small>}</div>}
   <label className="church-office-nav-search">Find a page<input type="search" placeholder="Search church tools…" value={navSearch} onChange={e=>setNavSearch(e.target.value)}/></label>
   <nav aria-label="Church Office navigation">
    {officeCategories.filter(category=>visibleRoutes.some(r=>r.category===category)).map(category=><div key={category} className="church-backoffice-nav-section">
     {category!=="Home"&&<p className="church-backoffice-nav-label">{category}</p>}
     {visibleRoutes.filter(r=>r.category===category).map(r=><Link key={r.href} href={r.href} aria-current={active?.href===r.href?"page":undefined} className={"church-backoffice-nav-link"+(active?.href===r.href?" is-current":"")}>{r.name}</Link>)}
    </div>)}
   </nav>
   {visibleRoutes.length===0&&<p className="church-office-nav-empty">No matching pages found.</p>}
   <button type="button" className="church-backoffice-all-tools" aria-expanded={allTools} onClick={()=>setAllTools(open=>!open)}>{allTools?"Show my tools":"Show all tools"}</button>
   <div className="church-backoffice-sidebar-footer">
    <p>Website appearance and public content are managed separately.</p>
    <Link href="/" target="_blank" rel="noopener noreferrer">View public website ↗</Link>
   </div>
  </aside>
  <div className="church-backoffice-workspace">
   <header className="church-backoffice-topbar">
    <div className="church-backoffice-context"><Link href="/admin">Church Office</Link><span aria-hidden="true">/</span><span aria-current="page">{title}</span></div>
    <div className="church-backoffice-top-actions"><Link href="/admin">Home</Link><Link href="/admin/help">Help</Link><Link href="/" target="_blank" rel="noopener noreferrer">View website ↗</Link></div>
   </header>
   <div className="church-backoffice-content">{pathname==="/admin"||pathname==="/admin/help"||canOpen(access,pathname)?children:loading?<p role="status">Checking permissions…</p>:<main className="church-admin-page"><section className="church-admin-panel"><h1>Access restricted</h1><p>Your Church Office role does not allow this area, or you are not signed in.</p><Link href="/admin">Return to Church Office</Link></section></main>}</div>
   <footer className="church-backoffice-footer">Salt &amp; Light Church · Private staff workspace · <Link href="/admin/help">Help</Link></footer>
  </div>
 </div>;
}


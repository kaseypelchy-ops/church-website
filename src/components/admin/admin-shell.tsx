"use client";
import Link from "next/link";
import Image from "next/image";
import {usePathname} from "next/navigation";
import type {ReactNode} from "react";

type Destination={name:string;href:string;category:string;hint?:string};
const routes:Destination[]=[
 {name:"Overview",href:"/admin",category:"General"},
 {name:"People & Households",href:"/admin/people",category:"People"},
 {name:"Ministries & Scheduling",href:"/admin/ministries",category:"People"},
 {name:"Events & Registrations",href:"/admin/events",category:"Operations"},
 {name:"Volunteer Interests",href:"/admin/volunteers",category:"Operations"},
 {name:"Contact Inquiries",href:"/admin/inquiries",category:"Operations"},
 {name:"Sunday Publishing Center",href:"/admin/sunday",category:"Communications"},
 {name:"Announcements",href:"/admin/announcements",category:"Communications"},
 {name:"Media Library",href:"/admin/media",category:"Communications"}
];
const categories=["General","People","Operations","Communications"];
export function AdminShell({children}:{children:ReactNode}){
 const pathname=usePathname();
 // The dashboard has its own first-class responsive navigation and layout.
 if(pathname==="/admin")return <>{children}</>;
 const isGiving=pathname==="/admin/giving";
 const active=routes.find(r=>r.href===(pathname==="/admin/bulletins"?"/admin/sunday":pathname)||r.href!=="/admin"&&pathname.startsWith(r.href+"/"));
 const title=pathname==="/admin/bulletins"?"Sunday Publishing / Bulletin Editor":isGiving?"Giving & Donations":pathname.startsWith("/admin/households/")?"Household Profile":pathname.startsWith("/admin/people/")?"Person Profile":active?.name||"Church Office";
 return <div className="church-backoffice-shell">
  <aside className="church-backoffice-sidebar" aria-label="Church Office sections">
   <Link href="/admin" className="church-backoffice-brand">
    <span className="church-backoffice-brandmark"><Image src="/images/brand/salt-and-light-primary.png" alt="Salt & Light Church logo" width={100} height={100} sizes="56px"/></span>
    <span><strong>Church Office</strong><small>Salt &amp; Light Church</small></span>
   </Link>
   <nav aria-label="Church Office navigation">
    {categories.map(category=><div key={category} className="church-backoffice-nav-section">
     {category!=="General"&&<p className="church-backoffice-nav-label">{category}</p>}
     {routes.filter(r=>r.category===category).map(r=><Link key={r.href} href={r.href} aria-current={active?.href===r.href?"page":undefined} className={"church-backoffice-nav-link"+(active?.href===r.href?" is-current":"")}>{r.name}</Link>)}
    </div>)}
   </nav>
   <div className="church-backoffice-sidebar-footer">
    <p>Website appearance and public content are managed separately.</p>
    <Link href="/" target="_blank" rel="noopener noreferrer">View public website ↗</Link>
   </div>
  </aside>
  <div className="church-backoffice-workspace">
   <header className="church-backoffice-topbar">
    <div className="church-backoffice-context"><Link href="/admin">Church Office</Link><span aria-hidden="true">/</span><span aria-current="page">{title}</span></div>
    <div className="church-backoffice-top-actions"><Link href="/admin">Dashboard</Link><Link href="/" target="_blank" rel="noopener noreferrer">View website ↗</Link></div>
   </header>
   <div className="church-backoffice-content">{children}</div>
   <footer className="church-backoffice-footer">Salt &amp; Light Church · Private staff workspace</footer>
  </div>
 </div>;
}

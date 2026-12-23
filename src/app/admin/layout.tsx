import {Suspense} from "react";
import type {ReactNode} from "react";
import {AdminShell} from "@/components/admin/admin-shell";
import "./admin-shell.css";
import "./navigation-polish.css";
export default function AdminLayout({children}:{children:ReactNode}){
 return <Suspense fallback={<div className="church-backoffice-loading" role="status">Loading Church Office…</div>}><AdminShell>{children}</AdminShell></Suspense>;
}


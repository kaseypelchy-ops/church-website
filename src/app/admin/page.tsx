import { AdminOverview } from "@/components/admin/admin-overview";
export const metadata = { title: "Church Administration | Salt & Light", robots: { index: false, follow: false } };
export default function AdminHome(){return <main className="church-admin-page"><AdminOverview/></main>;}

import "./dashboard.css";
import { AdminOverview } from "@/components/admin/admin-overview";
export const metadata = { title: "Church Administration", robots: { index: false, follow: false } };
export default function AdminHome(){return <main className="church-admin-page"><AdminOverview/></main>;}

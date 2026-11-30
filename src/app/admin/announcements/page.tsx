import { Suspense } from "react";
import { connection } from "next/server";
import { AnnouncementCenter } from "@/components/admin/announcement-center";
export const metadata={title:"Church Announcements",robots:{index:false,follow:false}};
async function DynamicAnnouncementCenter(){await connection();return <AnnouncementCenter/>;}
export default function Page(){return <main className="church-admin-page"><Suspense fallback={<p>Loading church announcements…</p>}><DynamicAnnouncementCenter/></Suspense></main>;}

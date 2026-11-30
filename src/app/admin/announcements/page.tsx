import { connection } from "next/server";
import {AnnouncementCenter} from "@/components/admin/announcement-center";
export const metadata={title:"Church Announcements",robots:{index:false,follow:false}};
export default async function Page(){await connection();return <main className="church-admin-page"><AnnouncementCenter/></main>;}

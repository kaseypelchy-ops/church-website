import { InquiryManager } from "@/components/contact/inquiry-manager";
export const metadata = { title: "Church Inquiries", robots: { index: false, follow: false } };
export default function AdminInquiriesPage(){return <main className="church-admin-page"><InquiryManager/></main>;}

import Link from "next/link";
import {officeDestinations} from "@/lib/church-office-navigation";
export const metadata={title:"Church Office Help | Salt & Light Church",robots:{index:false,follow:false}};
const guides=[
 {title:"Add or update a person",steps:["Open People & Families.","Find the person's name or choose to add a person.","Enter their details, then save.","Reopen the profile to confirm the changes."],href:"/admin/people",action:"Open people"},
 {title:"Schedule a volunteer",steps:["Open Volunteer Calendar.","Choose the month and select + Add on the date.","Select an active volunteer and ministry, then set the time.","Save and confirm the assignment appears on the calendar."],href:"/admin/volunteer-planner",action:"Open calendar"},
 {title:"Print a volunteer schedule",steps:["Open Volunteer Calendar and choose a month.","Choose a ministry for a calendar with full names, or Service roster for a single day.","Select Export PDF / Print.","Choose Save as PDF or a printer. Review the preview before printing."],href:"/admin/volunteer-planner",action:"Open planner"},
 {title:"Prepare the Sunday bulletin",steps:["Open Sunday Service.","Review the upcoming Sunday and select the bulletin editing area.","Add service information and announcements, then preview.","Review the print layout and publish or print only when ready."],href:"/admin/sunday",action:"Prepare Sunday"},
 {title:"Create an event",steps:["Open Events & Signups.","Add the date, time, location, and event details.","Save and verify the event details.","Use the registrations area to review signups or check people in."],href:"/admin/events",action:"Open events"},
 {title:"Review a volunteer request",steps:["Open Volunteer Requests.","Read the person's request and follow-up details.","Update the request using its available follow-up actions.","Assign the person to a ministry only after confirming their interest and any screening requirements."],href:"/admin/volunteers",action:"Open requests"},
 {title:"Find a tool",steps:["Use the Find a page search in the left menu.","Search by a normal word such as people, volunteers, event, or bulletin.","If a page is not shown, choose Show all tools.","Your workspace changes what is shown by default, not your actual access rights."],href:"/admin",action:"Go home"}
];
export default function ChurchOfficeHelp(){
 return <main className="church-admin-page"><div className="church-admin-wrap church-office-help">
 <header className="church-admin-header"><p className="eyebrow dark">CHURCH OFFICE · HELP</p><h1>How can we help?</h1><p>Simple instructions for common church tasks. You do not need to know technical terms to use Church Office.</p></header>
 <section className="church-admin-panel church-office-help-start"><h2>Start here</h2><p>Choose a task below. Every task links to the page where you can complete it. If you are unsure where something belongs, return to <Link href="/admin">Church Office Home</Link>.</p>
 <div className="church-office-help-links">{officeDestinations.filter(d=>!["/admin/people/import","/admin/help","/admin"].includes(d.href)).map(d=><Link key={d.href} href={d.href}><strong>{d.name}</strong><span>{d.description}</span></Link>)}</div></section>
 <section aria-label="Step-by-step instructions" className="church-office-guide-grid">{guides.map(guide=><article key={guide.title} className="church-admin-panel church-office-guide"><h2>{guide.title}</h2><ol>{guide.steps.map(step=><li key={step}>{step}</li>)}</ol><Link className="church-office-guide-action" href={guide.href}>{guide.action} →</Link></article>)}</section>
 <section className="church-admin-panel"><h2>Important notes</h2><p>Before confirming someone for a children's ministry, follow the church's volunteer screening process. Only authorized staff should handle clearance information. The workspace selector organizes tools but does not grant or limit database permissions.</p><p>If information does not save, look for a message on the page, check required fields, and avoid repeated submissions. Contact your designated church administrator if you cannot access a page.</p></section>
 </div></main>;
}

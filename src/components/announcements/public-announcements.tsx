import Link from "next/link";
import {announcementEventDate} from "@/lib/announcements";
import {publicAnnouncements} from "@/lib/public-announcements";
export async function PublicAnnouncements(){
 const items=await publicAnnouncements();
 if(!items.length)return null;
 return <section className="church-public-announcements"><div className="events-directory-heading"><p className="eyebrow dark">CHURCH NEWS</p><h2>Announcements</h2></div>
 <div className="church-public-announcement-grid">{items.map(a=><article key={a.id}><p className="eyebrow dark">{a.category}</p><h3>{a.title}</h3>{a.event_starts_on&&<p className="church-announcement-event-date"><strong>When:</strong> {announcementEventDate(a)}</p>}<p>{a.body}</p>{a.link_url&&<Link href={a.link_url} rel="noopener noreferrer">Learn more →</Link>}</article>)}</div>
 </section>;
}

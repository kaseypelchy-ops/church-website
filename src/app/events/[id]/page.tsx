import Link from "next/link";
import { notFound } from "next/navigation";
import { eventDate, getPublicEvent } from "@/lib/church-events";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ id: string }> };

export default async function EventDetailPage({ params }: Props) {
  const { id } = await params;
  const event = await getPublicEvent(id);
  if (!event) notFound();
  return <main className="interior-page event-detail">
    <section className="simple-page-header">
      <p className="eyebrow">{event.category || "CHURCH EVENT"}</p>
      <h1>{event.title}</h1>
      <p>{eventDate(event.starts_at)}</p>
    </section>
    <section className="church-event-details">
      <div className="church-event-meta">
        <div><strong>When</strong><p>{eventDate(event.starts_at)}</p>{event.ends_at && <p>Ends {eventDate(event.ends_at)}</p>}</div>
        {event.location && <div><strong>Where</strong><p>{event.location}</p></div>}
      </div>
      <div className="church-event-description">
        <h2>About this event</h2>
        <p>{event.description || "We look forward to seeing you there."}</p>
        {event.registration_url && <a className="salt-button salt-button--dark" href={event.registration_url} target="_blank" rel="noopener noreferrer">Event Registration ↗</a>}
        <p><Link href="/events">← All events</Link></p>
      </div>
    </section>
  </main>;
}

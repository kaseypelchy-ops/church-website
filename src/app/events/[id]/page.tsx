import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { eventDate, getPublicEvent } from "@/lib/church-events";
import { EventRegistration } from "@/components/events/event-registration";
import { registrationEmailConfigured } from "@/lib/registration-email";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const event = await getPublicEvent(id);
  if (!event) return { title: "Event Not Found", robots: { index: false, follow: false } };
  return {
    title: event.title,
    description: (event.description || "Upcoming church event at Salt & Light Church.").slice(0, 155),
    alternates: { canonical: `https://saltlightchurch.vercel.app/events/${id}` },
  };
}


async function EventDetail({ params }: Props) {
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
        {event.registration_enabled && !event.registration_url && new Date(event.starts_at) > new Date() && <EventRegistration eventId={event.id} confirmationEnabled={registrationEmailConfigured()} />}
        <p><Link href="/events">← All events</Link></p>
      </div>
    </section>
  </main>;
}

export default function EventDetailPage({ params }: Props) {
  return <Suspense fallback={<main className="interior-page"><section className="simple-page-header"><p>Loading event details…</p></section></main>}><EventDetail params={params} /></Suspense>;
}

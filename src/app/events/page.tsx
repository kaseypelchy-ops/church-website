import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Events & Calendar",
  description: "Explore upcoming events, worship gatherings, and opportunities to connect with Salt & Light Church.",
  alternates: { canonical: "https://saltlightchurch.vercel.app/events" },
};

import Image from "next/image";
import { Suspense } from "react";
import Link from "next/link";
import { PublicAnnouncements } from "@/components/announcements/public-announcements";
import { EventExplorer } from "@/components/events/event-explorer";
import { listPublicEvents } from "@/lib/church-events";
import { publicAnnouncements } from "@/lib/public-announcements";


async function PublicEvents() {
  const [events, announcements] = await Promise.all([listPublicEvents(500), publicAnnouncements()]);
  return <EventExplorer events={events} announcements={announcements} initialDate={new Date().toISOString()} />;
}

export default function EventsPage() {
  return (
    <main className="interior-page">
      <section className="interior-hero">
        <Image
          src="/images/placeholders/landscape/community-event.jpg"
          alt="Church community gathering placeholder"
          fill priority className="interior-hero-image"
        />
        <div className="interior-hero-overlay" />
        <div className="interior-hero-content"><h1>Gather. Connect.<span>Be part of what&apos;s happening.</span></h1></div>
      </section>
      <section className="events-directory">
        <div className="events-directory-heading"><p className="eyebrow dark">WHAT&apos;S COMING UP</p><h2>Upcoming at Salt & Light.</h2></div>
        <Suspense fallback={<p className="church-empty-events">Loading church events…</p>}><PublicEvents /></Suspense>
      </section>
      <Suspense fallback={null}><PublicAnnouncements/></Suspense>
      <section className="event-highlight">
        <div className="event-highlight-image"><Image src="/images/placeholders/landscape/missions-outreach.jpg" alt="Church outreach placeholder" width={1600} height={1000}/></div>
        <div className="event-highlight-copy">
          <p className="eyebrow dark">SERVE WITH US</p>
          <h2>Some of our most important events happen<span>out in the community.</span></h2>
          <p>Food drives, coat collections, shoe drives, mission projects, and service days are all part of how we put faith into action.</p>
          <Link href="/missions">Explore Missions & Outreach →</Link>
        </div>
      </section>
    </main>
  );
}

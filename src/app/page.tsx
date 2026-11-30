import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Salt & Light Church | Sunday Worship in Port Allegany",
  description: "Visit Salt & Light Church in Port Allegany, Pennsylvania. Join Sunday worship at 10:00 AM and discover opportunities to grow and serve.",
  alternates: { canonical: "https://saltlightchurch.vercel.app/" },
};

import Image from "next/image";
import { Suspense } from "react";
import Link from "next/link";
import { SiteButtonLink } from "@/components/ui/site-button";
import { EventList } from "@/components/events/event-list";
import { listPublicEvents } from "@/lib/church-events";

const ministries = [
  {
    title: "Bible Studies",
    description:
      "Grow deeper in faith through weekly studies, small groups, and fellowship.",
  },
  {
    title: "Youth Ministry",
    description:
      "A place for young people to build faith, friendships, and confidence.",
  },
  {
    title: "Community Outreach",
    description:
      "Serving our neighbors through food drives, clothing drives, missions, and local projects.",
  },
];


async function HomeUpcomingEvents() {
  const events = await listPublicEvents(3);
  return <EventList events={events} compact />;
}

export default function Home() {
  return (
    <main>
      <section className="hero">
        <Image
          className="hero-photo"
          src="/images/placeholders/landscape/hero-worship.jpg"
          alt="Church worship service placeholder"
          fill
          priority
          sizes="100vw"
        />
        <div className="hero-overlay" />

        <div className="hero-content">
          <p className="eyebrow">WELCOME TO SALT &amp; LIGHT CHURCH</p>

          <h1>
            Faith that moves
            <span>beyond Sunday.</span>
          </h1>

          <p className="hero-copy">
            Worship together. Grow in faith. Serve our community. Find a place
            where you can belong and make a difference.
          </p>

          <div className="hero-actions">
            <a className="button primary-button" href="#visit">
              Plan Your Visit
            </a>

            <a className="text-button" href="#worship">
              Watch Online <span>→</span>
            </a>
          </div>
        </div>

        <div className="scroll-indicator">
          <span>SCROLL</span>
          <div className="scroll-line" />
        </div>
      </section>

      <section className="service-strip" id="visit">
        <div>
          <span className="service-label">SUNDAY WORSHIP</span>
          <strong>10:00 AM</strong>
        </div>

        <div>
          <span className="service-label">CHILDREN&apos;S CHURCH</span>
          <strong>10:00 AM · Kid Zone</strong>
        </div>

        <div>
          <span className="service-label">LOCATION</span>
          <strong>Port Allegany, Pennsylvania</strong>
        </div>

        <Link href="/visit">Plan Your Visit →</Link>
      </section>

      <section className="intro-section" id="about">
        <div className="intro-heading">
          <p className="eyebrow dark">MORE THAN A SUNDAY MORNING</p>

          <h2>
            A church built around
            <span>faith, people, and purpose.</span>
          </h2>
        </div>

        <div className="intro-copy">
          <p>
            We believe church is more than a place you attend. It is a
            community where people worship together, encourage one another,
            grow in faith, and serve the people around them.
          </p>

          <p>
            Whether you have been part of a church your entire life or you are
            simply looking for a place to begin, there is a place for you here.
          </p>

          <Link href="/about">Learn About Our Church →</Link>
        </div>
      </section>

      <section className="ministries-section" id="ministries">
        <div className="section-heading">
          <div>
            <p className="eyebrow dark">FIND YOUR PLACE</p>
            <h2>Grow together.</h2>
          </div>

          <p>
            Ministries and programs designed to help every generation build
            meaningful relationships and grow in faith.
          </p>
        </div>

        <div className="ministry-grid">
          {ministries.map((ministry) => (
            <article className="ministry-card" key={ministry.title}>
              <div>
                <h3>{ministry.title}</h3>
                <p>{ministry.description}</p>
              </div>

              <Link href="/ministries">Explore →</Link>
            </article>
          ))}
        </div>
      </section>

      <section className="missions-parallax" id="missions">
        <Image
          className="missions-photo"
          src="/images/placeholders/landscape/missions-outreach.jpg"
          alt="Community outreach placeholder"
          fill
          sizes="100vw"
        />
        <div className="missions-overlay" />

        <div className="missions-content">
          <p className="eyebrow">FAITH IN ACTION</p>

          <h2>
            Serving our community
            <span>is part of who we are.</span>
          </h2>

          <p>
            From food drives and winter coats to mission projects and
            community events, we believe faith should make a visible
            difference outside the walls of the church.
          </p>

          <div className="mission-links"><Link href="/missions">Explore Community Outreach →</Link></div>

          <SiteButtonLink href="/missions" variant="light">Explore Our Missions</SiteButtonLink>
        </div>
      </section>

      <section className="events-section" id="events">
        <div className="section-heading">
          <div>
            <p className="eyebrow dark">WHAT&apos;S HAPPENING</p>
            <h2>Upcoming events.</h2>
          </div>

          <Link href="/events">View All Events →</Link>
        </div>

        <Suspense fallback={<p className="church-empty-events">Loading upcoming events…</p>}><HomeUpcomingEvents /></Suspense>
      </section>

      <section className="worship-section" id="worship">
        <div className="worship-image">
          <Image
            className="worship-photo"
            src="/images/placeholders/landscape/worship-band.jpg"
            alt="Worship team placeholder"
            width={1400}
            height={1000}
            sizes="(max-width: 950px) 100vw, 55vw"
          />
        </div>

        <div className="worship-content">
          <p className="eyebrow dark">WORSHIP WITH US</p>

          <h2>
            Music that brings
            <span>people together.</span>
          </h2>

          <p>
            Our worship team leads our church each week through music,
            reflection, and praise. Meet the musicians and vocalists who help
            shape our worship experience.
          </p>

          <Link href="/worship">Meet the Worship Team →</Link>
        </div>
      </section>

      <section className="giving-section" id="give">
        <div>
          <p className="eyebrow">GENEROSITY IN ACTION</p>

          <h2>
            Your giving helps
            <span>make ministry possible.</span>
          </h2>
        </div>

        <div>
          <p>
            Gifts support worship, ministry programs, missions, outreach, and
            the work our church does throughout the community.
          </p>

          <SiteButtonLink href="/give" variant="light">Learn About Giving</SiteButtonLink>
        </div>
      </section>

      <section className="visit-section">
        <p className="eyebrow dark">COME AS YOU ARE</p>

        <h2>
          There&apos;s a place
          <span>for you here.</span>
        </h2>

        <Link className="button dark-button" href="/visit">
          Plan Your First Visit
        </Link>
      </section>
    </main>
  );
}

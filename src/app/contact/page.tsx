import Image from "next/image";
import Link from "next/link";
import { SiteButton, SiteButtonLink } from "@/components/ui/site-button";

export default function ContactPage() {
  return (
    <main className="interior-page">
      <section className="interior-hero">
        <Image
          src="/images/placeholders/landscape/community-event.jpg"
          alt="Church community placeholder"
          fill
          priority
          className="interior-hero-image"
          sizes="100vw"
        />

        <div className="interior-hero-overlay" />

        <div className="interior-hero-content">
          <h1>
            We&apos;d be glad
            <span>to hear from you.</span>
          </h1>
        </div>
      </section>

      <section className="contact-intro">
        <div>
          <p className="eyebrow dark">CONTACT SALT & LIGHT</p>
          <h2>Questions are welcome.</h2>

          <p>
            Whether you&apos;re planning a first visit, looking for a ministry,
            asking about an event, or simply trying to learn more about the
            church, you can reach out here.
          </p>
        </div>

        <div className="contact-details">
          <article>
            <span>Sunday Worship</span>
            <strong>10:00 AM</strong>
          </article>

          <article>
            <span>Children&apos;s Church</span>
            <strong>10:00 AM</strong>
            <p>Kid Zone</p>
          </article>

          <article>
            <span>Location</span>
            <strong>Port Allegany, Pennsylvania</strong>
          </article>
        </div>
      </section>

      <section className="contact-form-section">
        <div className="contact-form-heading">
          <p className="eyebrow dark">SEND A MESSAGE</p>
          <h2>How can we help?</h2>

          <p>
            Online message submissions are being prepared. Until then, please connect with church leadership in person at Sunday worship.
          </p>
        </div>

        <div className="church-form"><p>Contact form coming soon. Visit us on Sunday at 10:00 AM to speak with a member of the church team.</p><SiteButtonLink href="/visit" variant="dark">Plan Your Visit</SiteButtonLink></div>
      </section>

      <section className="contact-next-steps">
        <div>
          <p className="eyebrow">NEW HERE?</p>
          <h2>
            Your next step can be
            <span>as simple as showing up.</span>
          </h2>
        </div>

        <div>
          <p>
            If you&apos;re thinking about visiting Salt & Light, our Plan Your
            Visit page covers Sunday times, Children&apos;s Church, what to
            expect, and how to get connected.
          </p>

          <SiteButtonLink href="/visit" variant="light">
            Plan Your Visit
          </SiteButtonLink>
        </div>
      </section>
    </main>
  );
}

import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Worship",
  description: "Learn about worship, music, and gathering together at Salt & Light Church in Port Allegany, Pennsylvania.",
  alternates: { canonical: "https://saltlightchurch.vercel.app/worship" },
};

import Image from "next/image";


export default function WorshipPage() {
  return (
    <main className="interior-page">
      <section className="interior-hero worship-page-hero">
        <Image
          src="/images/placeholders/landscape/worship-band.jpg"
          alt="Worship team placeholder"
          fill
          priority
          className="interior-hero-image"
        />
        <div className="interior-hero-overlay" />

        <div className="interior-hero-content">
          <p className="eyebrow">WORSHIP AT SALT & LIGHT</p>
          <h1>
            Music that brings
            <span>people together.</span>
          </h1>
        </div>
      </section>

      <section className="interior-intro">
        <div>
          <p className="eyebrow dark">OUR WORSHIP TEAM</p>
          <h2>Leading with purpose.</h2>
        </div>

        <div className="interior-copy">
          <p>
            Our worship team helps lead the church through music, reflection,
            and praise each week.
          </p>

          <p>
            We look forward to introducing the musicians and vocalists who help lead our services.
          </p>
        </div>
      </section>

      <section className="people-grid-section"><div className="people-grid"><p>Meet-the-team profiles will be added once the church approves the names, roles, and photographs.</p></div></section>
    </main>
  );
}

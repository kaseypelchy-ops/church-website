import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Contact Us",
  description: "Contact Salt & Light Church in Port Allegany, Pennsylvania with questions about worship, visiting, ministries, and events.",
  alternates: { canonical: "https://saltlightchurch.vercel.app/contact" },
};

import Image from "next/image";
import { SiteButtonLink } from "@/components/ui/site-button";
import { PrayerForm } from "@/components/contact/prayer-form";
import { ContactForm } from "@/components/contact/contact-form";
export default function ContactPage() {
 return <main className="interior-page">
  <section className="interior-hero"><Image src="/images/placeholders/landscape/community-event.jpg" alt="Church community placeholder" fill priority className="interior-hero-image" sizes="100vw"/>
   <div className="interior-hero-overlay"/><div className="interior-hero-content"><h1>We&apos;d be glad<span>to hear from you.</span></h1></div>
  </section>
  <section className="contact-intro"><div><p className="eyebrow dark">CONTACT SALT & LIGHT</p><h2>Questions are welcome.</h2>
   <p>Whether you&apos;re planning a first visit, looking for a ministry, asking about an event, or simply trying to learn more about the church, you can reach out here.</p></div>
   <div className="contact-details"><article><span>Sunday Worship</span><strong>10:00 AM</strong></article>
    <article><span>Children&apos;s Church</span><strong>10:00 AM</strong><p>Kid Zone</p></article>
    <article><span>Location</span><strong>Port Allegany, Pennsylvania</strong></article></div>
  </section>
  <section className="contact-form-section"><div className="contact-form-heading"><p className="eyebrow dark">SEND A MESSAGE</p>
   <h2>How can we help?</h2><p>Send general questions or messages to the church team. For sensitive prayer requests, use the dedicated <a href="#prayer">pastoral prayer form</a> below.</p></div><ContactForm/></section>
  <section className="contact-form-section" id="prayer"><div className="contact-form-heading"><p className="eyebrow dark">PRAYER</p><h2>How can we pray for you?</h2><p>Share a request directly with pastoral staff.</p></div><PrayerForm/></section>
  <section className="contact-next-steps"><div><p className="eyebrow">NEW HERE?</p><h2>Your next step can be<span>as simple as showing up.</span></h2></div>
   <div><p>If you&apos;re thinking about visiting Salt & Light, our Plan Your Visit page covers Sunday times, Children&apos;s Church, what to expect, and how to get connected.</p>
   <SiteButtonLink href="/visit" variant="light">Plan Your Visit</SiteButtonLink></div></section>
 </main>;
}

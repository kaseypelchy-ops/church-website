import type { Metadata } from "next";
export const metadata: Metadata = { title: "Church Leadership", description: "Leadership details will be published following church approval.", robots: { index: false, follow: false } };

export default function StaffPage() {
  return (
    <main className="interior-page">
      <section className="simple-page-header">
        <p className="eyebrow">OUR PEOPLE</p>
        <h1>
          Staff &amp;
          <span>leadership.</span>
        </h1>

        <p>
          Meet the people who help lead, serve, and support the ministries of
          Salt & Light Church.
        </p>
      </section>

      <section className="people-grid-section"><div className="people-grid"><p>Leadership profiles and photographs will be published after they are confirmed by the church.</p></div></section>
    </main>
  );
}

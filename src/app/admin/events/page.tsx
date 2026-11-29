import EventManager from "@/components/events/event-manager";

export const metadata = {
  title: "Event Administration",
  robots: { index: false, follow: false },
};

export default function EventAdminPage() {
  return <main className="church-admin-page"><EventManager /></main>;
}

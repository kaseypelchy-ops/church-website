import Link from "next/link";
import { ChurchEvent, eventDate, eventDay } from "@/lib/church-events";

export function EventList({ events, compact = false }: { events: ChurchEvent[]; compact?: boolean }) {
  if (events.length === 0) {
    return <p className="church-empty-events">Upcoming events will be posted here once dates and details are confirmed by church leadership.</p>;
  }
  return (
    <div className={compact ? "events-list" : "event-list"}>
      {events.map((event) => {
        const day = eventDay(event.starts_at);
        return (
          <article className="event-row" key={event.id}>
            <div className={compact ? "event-date" : "event-date-block"}>
              <span>{day.month}</span><strong>{day.day}</strong>
            </div>
            <div className={compact ? "event-details" : "event-row-copy"}>
              {!compact && <p>{event.category || "Church Event"}</p>}
              <h3>{event.title}</h3>
              <p>{eventDate(event.starts_at)}{event.location ? ` · ${event.location}` : ""}</p>
              {!compact && event.description && <span>{event.description.length > 190 ? `${event.description.slice(0, 190)}…` : event.description}</span>}
            </div>
            <div className={compact ? "event-row-action compact-event-action" : "event-row-action"}>
              <Link href={`/events/${event.id}`} aria-label={`View ${event.title}`}>Details →</Link>
            </div>
          </article>
        );
      })}
    </div>
  );
}

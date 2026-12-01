"use client";

import { useState } from "react";
import Link from "next/link";
import { ChurchEvent, CHURCH_TIME_ZONE, eventDate } from "@/lib/church-events";
import { announcementEventDate } from "@/lib/announcements";
import type { PublicAnnouncement } from "@/lib/public-announcements";

type View = "calendar" | "list";

// Calendar uses the church's local day, not the visitor's timezone.
function easternParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: CHURCH_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const number = (kind: string) => Number(parts.find((part) => part.type === kind)?.value ?? "0");
  return { year: number("year"), month: number("month") - 1, day: number("day") };
}
function keyOf(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
function normalizeTitle(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ");
}

type CalendarEntry = { key: string; title: string; href: string; date: string; description: string; kind: "event" | "announcement"; start: string; end: string };

export function EventExplorer({ events, announcements = [], initialDate }: { events: ChurchEvent[]; announcements?: PublicAnnouncement[]; initialDate: string }) {
  const initial = easternParts(new Date(initialDate));
  const [view, setView] = useState<View>("calendar");
  const [selectedMonth, setSelectedMonth] = useState(initial.year * 12 + initial.month);

  const year = Math.floor(selectedMonth / 12);
  const month = ((selectedMonth % 12) + 12) % 12;
  const startWeekday = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;
  const today = keyOf(initial.year, initial.month, initial.day);
  const monthStart = keyOf(year, month, 1);
  const monthEnd = keyOf(year, month, daysInMonth);
  const name = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(Date.UTC(year, month, 1)));

  const churchEvents: CalendarEntry[] = events.map(event => {
    const date = easternParts(new Date(event.starts_at));
    const day = keyOf(date.year, date.month, date.day);
    return {
      key: "event-" + event.id, title: event.title, href: "/events/" + event.id,
      date: day, start: day, end: day, description: eventDate(event.starts_at) + (event.location ? " · " + event.location : ""),
      kind: "event" as const,
    };
  });

  // A dated announcement is a calendar item, even without a separate church_events record.
  // An announcement representing a registered event of the same name and start date
  // is not shown twice on the calendar.
  const announcementEntries: CalendarEntry[] = announcements.flatMap(announcement => {
    const start = announcement.event_starts_on;
    if (!start || !/^\d{4}-\d{2}-\d{2}$/.test(start)) return [];
    const end = announcement.event_ends_on && announcement.event_ends_on >= start ? announcement.event_ends_on : start;
    const alreadyAnEvent = churchEvents.some(event =>
      normalizeTitle(event.title) === normalizeTitle(announcement.title) && event.date >= start && event.date <= end
    );
    if (alreadyAnEvent) return [];
    return [{
      key: "announcement-" + announcement.id, title: announcement.title,
      href: "#announcement-" + announcement.id, date: start, start, end,
      description: announcementEventDate(announcement), kind: "announcement" as const,
    }];
  });

  const entries = [...churchEvents, ...announcementEntries];
  const monthEntries = entries.filter(entry => entry.start <= monthEnd && entry.end >= monthStart).sort((a,b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
  const grouped = new Map<string, CalendarEntry[]>();
  for (const entry of monthEntries) {
    for (let day = 1; day <= daysInMonth; day++) {
      const date = keyOf(year, month, day);
      if (entry.start > date || entry.end < date) continue;
      grouped.set(date, [...(grouped.get(date) ?? []), entry]);
    }
  }

  return <div className="church-event-explorer">
    <div className="church-calendar-controls">
      <div className="church-view-switch" role="group" aria-label="Event display style">
        <button type="button" aria-pressed={view === "calendar"} onClick={() => setView("calendar")}>Calendar</button>
        <button type="button" aria-pressed={view === "list"} onClick={() => setView("list")}>List</button>
      </div>
      <div className="church-month-controls">
        <button type="button" aria-label="Previous month" onClick={() => setSelectedMonth(value => value - 1)}>‹</button>
        <h3 aria-live="polite">{name}</h3>
        <button type="button" aria-label="Next month" onClick={() => setSelectedMonth(value => value + 1)}>›</button>
        <button type="button" onClick={() => setSelectedMonth(initial.year * 12 + initial.month)}>Today</button>
      </div>
    </div>
    {view === "list" ? (
      monthEntries.length ? <div className="event-list">
        {monthEntries.map(entry => {
          const firstDay = entry.start < monthStart ? monthStart : entry.start;
          const [y,m,d] = firstDay.split("-").map(Number);
          const abbreviated = new Intl.DateTimeFormat("en-US",{timeZone:"UTC",month:"short"}).format(new Date(Date.UTC(y,m-1,d)));
          return <article className="event-row" key={entry.key}>
            <div className="event-date-block"><span>{abbreviated}</span><strong>{d}</strong></div>
            <div className="event-row-copy"><p>{entry.kind === "announcement" ? "Community announcement" : "Church event"}</p><h3>{entry.title}</h3><p>{entry.description}</p></div>
            <div className="event-row-action"><Link href={entry.href} aria-label={`View ${entry.title}`}>Details →</Link></div>
          </article>;
        })}
      </div> : <p className="church-calendar-empty">There are no upcoming events scheduled for {name}.</p>
    ) : (
      <>
        <div className="church-calendar-scroll" role="region" aria-label={`Events in ${name}`} tabIndex={0}>
          <div className="church-calendar">
            <div className="church-calendar-weekdays" aria-hidden="true">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day => <span key={day}>{day}</span>)}
            </div>
            <div className="church-calendar-grid">
              {Array.from({ length: cells }, (_, index) => {
                const dayNumber = index - startWeekday + 1;
                const outside = dayNumber < 1 || dayNumber > daysInMonth;
                const cellKey = outside ? "" : keyOf(year, month, dayNumber);
                const dayEvents = outside ? [] : (grouped.get(cellKey) ?? []);
                return <div className={`church-calendar-cell${outside ? " church-calendar-cell--outside" : ""}${cellKey === today ? " church-calendar-cell--today" : ""}`} key={index}>
                  {!outside && <><p className="church-calendar-date">{dayNumber}{cellKey === today ? " · Today" : ""}</p>
                    {dayEvents.map(entry => <Link className={`church-calendar-event${entry.kind === "announcement" ? " church-calendar-event--announcement" : ""}`} key={entry.key} href={entry.href} title={entry.description}>
                      {entry.title}
                    </Link>)}
                  </>}
                </div>;
              })}
            </div>
          </div>
        </div>
        <p className="church-calendar-help">Dates use Eastern Time. On smaller screens, scroll sideways to view the full week. Select an item for more details.</p>
        {monthEntries.length === 0 && <p className="church-calendar-empty">There are no upcoming events or dated announcements scheduled for {name}.</p>}
      </>
    )}
  </div>;
}

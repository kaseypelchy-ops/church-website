export type RegistrationFilter = "active" | "cancelled" | "all";

export type AttendeeRegistration = {
  id: string;
  attendee_name: string;
  attendee_email: string;
  checked_in_at: string | null;
  created_at: string;
  cancelled_at: string | null;
};

const timeZone = "America/New_York";
const easternDateTime = new Intl.DateTimeFormat("en-US", {
  timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "numeric", minute: "2-digit", hour12: true, timeZoneName: "short",
});
const easternDate = new Intl.DateTimeFormat("en-US", {
  timeZone, year: "numeric", month: "2-digit", day: "2-digit",
});

export function filterRegistrations<T extends AttendeeRegistration>(
  registrations: readonly T[], filter: RegistrationFilter, search: string,
): T[] {
  const query = search.trim().toLowerCase();
  return registrations.filter((registration) => {
    const statusMatches = filter === "all"
      || (filter === "cancelled" ? Boolean(registration.cancelled_at) : !registration.cancelled_at);
    return statusMatches && (!query
      || registration.attendee_name.toLowerCase().includes(query)
      || registration.attendee_email.toLowerCase().includes(query));
  });
}

function spreadsheetFormula(value: string): boolean {
  // Spreadsheet applications can ignore leading spaces and control characters.
  // Neutralize formulas before quoting; CSV quotes alone do not prevent them.
  for (const character of value) {
    const code = character.charCodeAt(0);
    if (character === "\t" || character === "\r" || character === "\n") return true;
    if (!character.trim() || code < 32 || (code >= 127 && code <= 159)
      || (code >= 0x200b && code <= 0x200f) || (code >= 0x202a && code <= 0x202e)
      || (code >= 0x2060 && code <= 0x206f)) continue;
    return "=+-@".includes(character);
  }
  return false;
}

function csvCell(value: string): string {
  const safeValue = spreadsheetFormula(value) ? `'${value}` : value;
  return `"${safeValue.replace(/"/g, '""')}"`;
}

function formatEastern(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : easternDateTime.format(date);
}

export function registrationsCsv(
  event: { title: string; starts_at: string }, registrations: readonly AttendeeRegistration[],
): string {
  const rows = [
    ["Event", "Event date (Eastern)", "Name", "Email", "Registration status", "Attendance status",
      "Registered at (Eastern)", "Checked in at (Eastern)", "Cancelled at (Eastern)"],
    ...registrations.map((registration) => [
      event.title,
      formatEastern(event.starts_at),
      registration.attendee_name,
      registration.attendee_email,
      registration.cancelled_at ? "Cancelled" : "Active",
      !registration.cancelled_at && registration.checked_in_at ? "Attended" : "Not attended",
      formatEastern(registration.created_at),
      registration.cancelled_at ? "" : formatEastern(registration.checked_in_at),
      formatEastern(registration.cancelled_at),
    ]),
  ];
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

export function registrationCsvFilename(
  eventTitle: string, filter: RegistrationFilter, hasSearch: boolean, now = new Date(),
): string {
  const slug = eventTitle.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64).replace(/-+$/g, "") || "event";
  const parts = easternDate.formatToParts(now);
  const date = ["year", "month", "day"].map((type) => parts.find((part) => part.type === type)?.value).join("-");
  return `${slug}-registrations-${filter}${hasSearch ? "-search" : ""}-${date}.csv`;
}

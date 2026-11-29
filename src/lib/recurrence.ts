import { CHURCH_TIME_ZONE } from "@/lib/church-events";

// Generate bounded independent records, preserving Eastern wall-clock time through DST.
// An invalid/nonexistent wall-clock time (such as 2:30 AM during spring-forward) is rejected.
type Frequency = "weekly" | "monthly";
type EasternWall = { year: number; month: number; day: number; hour: number; minute: number; second: number };

function easternWall(date: Date): EasternWall {
  const tokens = new Intl.DateTimeFormat("en-US", {
    timeZone: CHURCH_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const part = (name: string) => Number(tokens.find((item) => item.type === name)?.value ?? "0");
  return { year: part("year"), month: part("month"), day: part("day"), hour: part("hour"), minute: part("minute"), second: part("second") };
}

function offsetMinutes(date: Date): number {
  const part = new Intl.DateTimeFormat("en-US", { timeZone: CHURCH_TIME_ZONE, timeZoneName: "shortOffset" })
    .formatToParts(date).find((token) => token.type === "timeZoneName")?.value ?? "";
  const match = /^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(part);
  if (!match) throw new Error("Cannot determine Eastern Time offset.");
  return (match[1] === "+" ? 1 : -1) * (Number(match[2]) * 60 + Number(match[3] ?? 0));
}

function fromEasternWall(wall: EasternWall): Date {
  const utcWall = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second);
  let guess = utcWall + 5 * 60 * 60 * 1000;
  for (let attempt = 0; attempt < 4; attempt++) {
    const corrected = utcWall - offsetMinutes(new Date(guess)) * 60000;
    if (guess === corrected) break;
    guess = corrected;
  }
  const actual = easternWall(new Date(guess));
  if (Object.keys(wall).some((key) => actual[key as keyof EasternWall] !== wall[key as keyof EasternWall])) {
    throw new Error("One occurrence falls at a nonexistent Eastern Time due to daylight saving. Choose a different time.");
  }
  return new Date(guess);
}

export function generateRecurringEvents(
  event: Record<string, unknown>,
  frequency: Frequency,
  count: number,
): Record<string, unknown>[] {
  if (!Number.isInteger(count) || count < 2 || count > 52) {
    throw new Error("Choose between 2 and 52 occurrences.");
  }
  if (frequency !== "weekly" && frequency !== "monthly") throw new Error("Choose a valid repeat pattern.");
  const firstStart = new Date(String(event.starts_at));
  if (!Number.isFinite(firstStart.getTime())) throw new Error("Invalid event date.");
  const firstWall = easternWall(firstStart);
  const originalDuration = event.ends_at ? new Date(String(event.ends_at)).getTime() - firstStart.getTime() : null;
  if (originalDuration !== null && (!Number.isFinite(originalDuration) || originalDuration <= 0)) {
    throw new Error("The event end time must follow the start time.");
  }
  const generated: Record<string, unknown>[] = [];
  for (let i = 0; i < count; i++) {
    let day: Date;
    if (frequency === "weekly") {
      day = new Date(Date.UTC(firstWall.year, firstWall.month - 1, firstWall.day + i * 7));
    } else {
      const monthStart = new Date(Date.UTC(firstWall.year, firstWall.month - 1 + i, 1));
      const lastDay = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 0)).getUTCDate();
      day = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth(), Math.min(firstWall.day, lastDay)));
    }
    const nextStart = fromEasternWall({
      ...firstWall, year: day.getUTCFullYear(), month: day.getUTCMonth() + 1, day: day.getUTCDate(),
    });
    generated.push({
      ...event,
      starts_at: nextStart.toISOString(),
      ends_at: originalDuration === null ? null : new Date(nextStart.getTime() + originalDuration).toISOString(),
    });
  }
  return generated;
}

import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { filterRegistrations, registrationsCsv, registrationCsvFilename } = loadTypeScript("src/lib/registration-export.ts");

const event = { title: "Men’s Bible Study", starts_at: "2026-12-10T23:00:00Z" };
const attendee = {
  id: "registration-1", attendee_name: "José Example", attendee_email: "jose@example.org",
  checked_in_at: null, created_at: "2026-11-30T15:20:00Z", cancelled_at: null,
};

// Parse independently so tests verify the downloadable file's contents, including
// quoted newlines and escaped quotes, instead of repeating the CSV encoder.
function parseCsv(csv) {
  assert.equal(csv.charCodeAt(0), 0xfeff, "CSV should open as UTF-8 in spreadsheet apps");
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let index = 1; index < csv.length; index++) {
    const character = csv[index];
    if (character === '"') {
      if (quoted && csv[index + 1] === '"') { field += '"'; index++; }
      else quoted = !quoted;
    } else if (!quoted && character === ",") {
      row.push(field); field = "";
    } else if (!quoted && character === "\r" && csv[index + 1] === "\n") {
      row.push(field); rows.push(row); row = []; field = ""; index++;
    } else field += character;
  }
  assert.equal(quoted, false, "All quoted fields must close");
  assert.equal(field, "");
  assert.deepEqual(row, []);
  return rows;
}

test("name and email search intersects the status filter without changing source order or data", () => {
  const rows = Object.freeze([
    Object.freeze({ ...attendee, id: "1", attendee_name: "Alice Smith" }),
    Object.freeze({ ...attendee, id: "2", attendee_name: "Bob Lee", attendee_email: "ALICE@example.org", cancelled_at: "2026-11-30T16:00:00Z" }),
    Object.freeze({ ...attendee, id: "3", attendee_name: "Alice Jones", checked_in_at: "2026-11-30T16:10:00Z" }),
  ]);
  assert.deepEqual(filterRegistrations(rows, "active", "  ALICE  ").map((row) => row.id), ["1", "3"]);
  assert.deepEqual(filterRegistrations(rows, "cancelled", "alice").map((row) => row.id), ["2"]);
  assert.deepEqual(filterRegistrations(rows, "all", "aLiCe").map((row) => row.id), ["1", "2", "3"]);
  assert.deepEqual(filterRegistrations(rows, "all", "  \t  "), rows);
  assert.deepEqual(filterRegistrations(rows, "all", "nobody"), []);
  assert.deepEqual(filterRegistrations([], "all", "alice"), []);
  assert.notEqual(filterRegistrations(rows, "all", ""), rows);
  assert.equal(filterRegistrations(rows, "active", "smith")[0], rows[0]);
});

test("CSV round-trips Unicode, commas, quotes, and embedded newlines into the intended columns", () => {
  const customEvent = { ...event, title: 'Supper, "Friends"\nAll welcome' };
  const registration = { ...attendee, attendee_name: 'José "Pepe", Jr.\r\nExample', checked_in_at: "2026-12-10T22:55:00Z" };
  const csv = registrationsCsv(customEvent, [registration]);
  const rows = parseCsv(csv);
  assert.equal(rows.length, 2);
  assert.ok(rows.every((row) => row.length === 9));
  assert.deepEqual(rows[0], ["Event", "Event date (Eastern)", "Name", "Email", "Registration status", "Attendance status",
    "Registered at (Eastern)", "Checked in at (Eastern)", "Cancelled at (Eastern)"]);
  assert.equal(rows[1][0], customEvent.title);
  assert.equal(rows[1][2], registration.attendee_name);
  assert.equal(rows[1][3], registration.attendee_email);
  assert.equal(rows[1][4], "Active");
  assert.equal(rows[1][5], "Attended");
  assert.match(rows[1][1], /12\/10\/2026.*6:00.*PM EST$/);
  assert.match(rows[1][6], /11\/30\/2026.*10:20.*AM EST$/);
  assert.match(rows[1][7], /12\/10\/2026.*5:55.*PM EST$/);
  assert.equal(rows[1][8], "");
  assert.ok(csv.endsWith("\r\n"));
});

test("formula-looking event titles, names, and emails are neutralized after leading whitespace and controls", () => {
  for (const value of ["=1+1", "+SUM(1,2)", "-1+2", "@SUM(1,2)", "  =1+1", "\t=1+1", "\r+1", "\n@A1",
    "\u0000\u001f =1+1", "\u007f\u0085-1", "\u00a0=1+1", "\u200b\u202e\u2060@A1", "\tOrdinary text"]) {
    const rows = parseCsv(registrationsCsv({ ...event, title: value }, [{ ...attendee, attendee_name: value, attendee_email: value }]));
    for (const index of [0, 2, 3]) assert.equal(rows[1][index], `'${value}`);
  }
  const normal = parseCsv(registrationsCsv(event, [{ ...attendee, attendee_name: "Jean-Luc O’Neill", attendee_email: "name+tag@example.org" }]))[1];
  assert.equal(normal[2], "Jean-Luc O’Neill");
  assert.equal(normal[3], "name+tag@example.org");
});

test("cancelled rows never export an attended status or check-in date, and missing dates stay blank", () => {
  const [header, active, cancelled] = parseCsv(registrationsCsv(event, [
    attendee,
    { ...attendee, cancelled_at: "2026-11-30T16:30:00Z", checked_in_at: "2026-11-30T16:00:00Z", created_at: "invalid" },
  ]));
  assert.equal(header.length, 9);
  assert.equal(active[4], "Active");
  assert.equal(active[5], "Not attended");
  assert.equal(active[7], "");
  assert.equal(active[8], "");
  assert.equal(cancelled[4], "Cancelled");
  assert.equal(cancelled[5], "Not attended");
  assert.equal(cancelled[6], "");
  assert.equal(cancelled[7], "");
  assert.match(cancelled[8], /11\/30\/2026.*11:30.*AM EST$/);
});

test("summer event dates use Eastern daylight time and empty exports contain only headers", () => {
  const summer = parseCsv(registrationsCsv({ ...event, starts_at: "2027-07-04T15:00:00Z" }, [attendee]))[1];
  assert.match(summer[1], /07\/04\/2027.*11:00.*AM EDT$/);
  assert.deepEqual(parseCsv(registrationsCsv(event, [])), [["Event", "Event date (Eastern)", "Name", "Email", "Registration status", "Attendance status",
    "Registered at (Eastern)", "Checked in at (Eastern)", "Cancelled at (Eastern)"]]);
});

test("exported rows match the same status and search selection used for the displayed list", () => {
  const selected = filterRegistrations([
    attendee,
    { ...attendee, id: "2", attendee_name: "Another Person", attendee_email: "another@example.org" },
    { ...attendee, id: "3", cancelled_at: "2026-11-30T16:00:00Z" },
  ], "active", "JOSÉ");
  const rows = parseCsv(registrationsCsv(event, selected));
  assert.equal(rows.length, 2);
  assert.equal(rows[1][2], "José Example");
  assert.equal(rows[1][4], "Active");
});

test("filenames use a safe bounded event slug and the selected scope with the Eastern calendar date", () => {
  const now = new Date("2026-12-01T02:30:00Z");
  assert.equal(registrationCsvFilename(event.title, "active", false, now), "men-s-bible-study-registrations-active-2026-11-30.csv");
  assert.equal(registrationCsvFilename("  Café / Welcome: Supper?  ", "cancelled", true, now), "cafe-welcome-supper-registrations-cancelled-search-2026-11-30.csv");
  assert.equal(registrationCsvFilename("東京 / 🕊", "all", false, now), "event-registrations-all-2026-11-30.csv");
  const long = registrationCsvFilename("A".repeat(300), "all", true, now);
  assert.equal(long, `${"a".repeat(64)}-registrations-all-search-2026-11-30.csv`);
  assert.match(long, /^[a-z0-9-]+\.csv$/);
});

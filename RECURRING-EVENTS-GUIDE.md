# Recurring event scheduling

The event manager can now create **weekly** or **monthly** repeating occurrences. A series is a bulk insertion of **independent event records** into the existing Supabase `church_events` table.

## Usage
1. Visit `/admin/events` and sign in.
2. Create a new event with its first start date and optional end date.
3. Select **Every week** or **Every month**.
4. Choose 2–52 occurrences (including the first).
5. Choose Draft or Published and save.

Each occurrence appears in the existing calendar and list independently. Editing or deleting an occurrence does not affect the other dates. This is deliberate: **series-wide updates/cancellation are not yet implemented**.

## Timezone behavior
- Recurrence preserves the same Eastern clock time across daylight saving changes.
- On monthly patterns, the 29th, 30th, or 31st falls on the last day of a shorter month.
- Nonexistent Eastern wall-clock times during spring DST shifts are rejected with an explanation.
- Event duration is held constant in elapsed minutes.
- The admin form currently interprets the date/time field using the administrator's browser timezone, as before; use a device set to Eastern Time.

## Database setup
No migration or additional credentials required. This writes standard individual events using the existing authorized Supabase endpoint.

## Acceptance tests
- Weekly event across DST boundary retains same Eastern local time.
- Monthly recurring event on the 31st clamps to shorter months.
- Published occurrences appear on the public calendar; drafts do not.
- Editing one event leaves other occurrences untouched.
- Invalid count and malformed dates return a validation error.
- A failed batch creates no partial series.

# Church Events — Public Calendar

The public `/events` page includes **Calendar** and **List** views. Both use published upcoming events from the existing Supabase `church_events` table, with dates grouped by America/New_York.

- Visitors can move between months and return to the current month using the Today button.
- Events are linked to their existing detail pages.
- No additional database migration, keys, or admin setup is necessary.
- Draft events never appear. Past events are excluded from this upcoming-events feed.
- Current data retrieval is capped at 500 upcoming events. If the church approaches this limit, implement per-month backend pagination.
- Test near the Eastern midnight boundary and daylight saving transitions; the public calendar uses Eastern date grouping.
- The desktop grid scrolls horizontally on narrow screens rather than cramming seven columns into unreadable cards.

## Manual checks
1. Publish a test event with a confirmed future start time.
2. Confirm the correct date in the calendar and list views.
3. Use next/previous month navigation and Today.
4. Open the event detail link and return.
5. Save as draft and confirm it is removed publicly.
6. Verify the page at mobile widths.

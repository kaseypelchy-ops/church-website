# Church administration dashboard
Visit `/admin`. It uses the same existing approved church administrator accounts as event management, inquiries and volunteers.
Summary:
- Upcoming events: published events with start date at or after current UTC time.
- Active registrations: all not-cancelled registrations, including past events.
- New inquiries: unresolved messages still in New status (not In Progress).
- Volunteer follow-ups: New or Contacted volunteer interest records.
- Next five events: earliest five published future events.
Each count uses PostgREST exact server-side counting rather than a 1,000-row sample, so counts remain accurate as lists grow.
No new database migration, email integration, or sensitive service-role key is needed.
All overview data requires the existing allowlisted administrator token and has private no-store cache headers.
The overview is a navigation and reporting surface, not a replacement for workflow-specific management screens.

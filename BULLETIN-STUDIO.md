# Sunday Bulletin Studio — first release
Open /admin/bulletins and sign in using the existing approved church administrator credentials.

Features: private drafts, publish/final state, full-page and folded templates, editable headings, paragraphs, event blocks, image-by-URL blocks, links, dividers, drag-to-reorder (with accessible up/down alternatives), insert live published events, duplicate prior bulletins, autosave existing bulletins, Print / Save as PDF.

Print: for a folded bulletin choose paper US Letter, landscape and double-sided flip on short edge; test a sample sheet before printing a batch. Browser print/PDF is used; no separate PDF server is installed. Long content can overflow and should be reviewed in preview.

Important limitations: image uploads, QR rendering, approvals/history, server-generated downloadable PDFs, and fully freeform spatial dragging are not in this first release. Image blocks currently accept trusted publicly accessible image URLs only. Staff should use the browser Print menu's Save as PDF option. No bulk email or public bulletin posting is enabled.

Migration 006_church_bulletins.sql adds a staff-only RLS table. Staff access uses the same event_admins allowlist as the existing website administration.

## Optimization release
Existing bulletins are preserved. Legacy blocks with no panel assignment are split between inside-left and inside-right when opened, then saved with explicit panel identifiers. The cover and back cover are composed automatically, with optional additional blocks. Staff choose a panel, drag/reorder blocks there, or change a block's panel dropdown. Event URLs render as compact scannable QR codes instead of multi-line raw URLs. Each sheet has fixed US Letter print dimensions. The editor checks overflow via scroll dimensions of the on-screen panels and prevents printing if overflow is detected (browser printing may still vary: always inspect paper output).

QR codes are loaded from api.qrserver.com based only on publicly accessible URLs. No contact, member or pastoral data should ever be entered as a QR destination. Printing QR codes requires network access and must be checked by scanning a test print.

## Official cover logo
The front-cover layout uses the same official `public/images/brand/salt-and-light-primary.png` file as the website header. It is centered and scaled for both folded and full-page printing. No saved bulletin content or database schema changes are required. Ensure background graphics are enabled in browser print settings to retain the forest-green cover.

## Administration dashboard and historical bulletins
The `/admin` dashboard now includes a prominent Sunday Bulletins section, summary of loaded saved editions, the five newest bulletin records, and links to create or open a bulletin. The studio sidebar has a searchable history with year and draft/final status filters, ordered by Sunday date. Existing bulletin records and content are unchanged. The current API fetches up to 200 editions, so history views and dashboard metrics reflect loaded records; pagination will be needed if the archive grows beyond that limit. Deleting a bulletin is permanent, so avoid deleting finalized historical editions.

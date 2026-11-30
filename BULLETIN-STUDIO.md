# Sunday Bulletin Studio — first release
Open /admin/bulletins and sign in using the existing approved church administrator credentials.

Features: private drafts, publish/final state, full-page and folded templates, editable headings, paragraphs, event blocks, image-by-URL blocks, links, dividers, drag-to-reorder (with accessible up/down alternatives), insert live published events, duplicate prior bulletins, autosave existing bulletins, Print / Save as PDF.

Print: for a folded bulletin choose paper US Letter, landscape and double-sided flip on short edge; test a sample sheet before printing a batch. Browser print/PDF is used; no separate PDF server is installed. Long content can overflow and should be reviewed in preview.

Important limitations: image uploads, QR rendering, approvals/history, server-generated downloadable PDFs, and fully freeform spatial dragging are not in this first release. Image blocks currently accept trusted publicly accessible image URLs only. Staff should use the browser Print menu's Save as PDF option. No bulk email or public bulletin posting is enabled.

Migration 006_church_bulletins.sql adds a staff-only RLS table. Staff access uses the same event_admins allowlist as the existing website administration.

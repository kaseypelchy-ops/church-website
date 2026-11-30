# Salt & Light Church — site audit and release notes
Date: 2026-11-30. Source repository: kaseypelchy-ops/church-website. Live URL: https://saltlightchurch.vercel.app

## Audit methods
- Fetched and checked response status, title, headings, forms, image counts, and internal links on all 11 public pages and 4 administration pages via the live Vercel deployment.
- Checked three linked dynamic event pages: all responded HTTP 200.
- Reviewed repository components and styles for metadata, semantics, responsive breakpoints, form validation, event handling, authentication, and security.
- Reviewed source for access controls and limits. No authenticated administrator credentials were used. No test messages, registrations, volunteer interests, or other live data were created.
- This is a live-route plus source review, **not** a complete visual regression or interactive browser/device test. Manual desktop/mobile visual QA and authenticated end-to-end acceptance tests remain open.

## Verified route observations
All 11 public pages and the 4 administrator pages tested returned HTTP 200. The live `/sitemap.xml` and `/robots.txt` endpoints initially returned HTTP 404. The public pages initially shared the generic title "Salt & Light Church"; administrator pages already included noindex metadata.
Forms were present on Contact and Get Involved. GET requests to POST-only form endpoints returned HTTP 405 as expected.
The three inspected event detail pages responded HTTP 200. The payment endpoint is intentionally not enabled until the church confirms its approved giving provider link.

## Changes implemented
P1: Add sitemap and robots handlers; expose public pages, disallow API and administrator crawling; omit draft leadership page from sitemap.
P1: Define descriptive, unique per-page titles and descriptions, canonical URLs, and dynamic published event metadata; keep leadership page unindexed.
P2: Add a skip-to-main-content link and visible keyboard focus treatment, provide a control relationship for the responsive navigation and Escape-to-close behavior.
P2: Fix Giving page CTA to open Contact rather than Plan Your Visit.
P2: Add conservative security headers (nosniff, strict-origin-when-cross-origin referrer, deny framing, disable unused camera/microphone/geolocation).
P2: Add source-level regression tests for SEO metadata, accessibility linkage, and giving CTA.

## Not complete / follow-up by priority
P1 — Full authenticated testing: sign in as a pre-approved church admin; test event create/edit/registration/check-in/cancel, contact inquiry review, and volunteer status updates. No credentials were accessed in this audit.
P1 — Submit and verify actual messages and volunteer expressions of interest through the public site; clean up test submissions afterward, and verify RLS from unprivileged clients. Current code checks token and allowlist for private reads.
P1 — Abuse protection: anonymous contact and volunteer endpoints currently rely on field validation and a hidden honeypot; configure distributed per-IP rate limiting, provider protection, and appropriate retention and deletion policies before wider promotion.
P1 — Content sign-off: confirm public worship times, actual street address, children's ministry practices, staff profiles, photo permissions, and approved donation link.
P2 — Manual visual QA: inspect desktop widths 1440, 1280, and 1024px and mobile widths 390 and 320px. Check horizontal overflow, long headings, header menu tap targets, calendar horizontal scrolling, active focus states, input validation and success messages.
P2 — Accessibility: perform keyboard-only journey, mobile screen-reader checks, contrast tests, and automated axe/WCAG scanning in a rendered browser.
P2 — Performance: Lighthouse field and lab tests on mobile; inspect image resources and font delivery before assigning performance scores.
P2 — Metadata: social preview image can be added after church photography/brand artwork approval.

## Launch readiness
The code and deployment checks do not themselves constitute production acceptance. Obtain church board/content approval, implement abuse protection, run real-device and end-to-end test passes, and confirm backups/data retention before announcing the site publicly.

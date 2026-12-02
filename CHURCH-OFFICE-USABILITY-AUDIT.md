# Church Office usability inventory and rollout

Last reviewed: 2026-12-02. Based on the live source tree and merged feature history; staff usability tests are outstanding.

## Primary user journeys

| Staff goal | Main place | Data or process |
| --- | --- | --- |
| Find and update a person or household | People & Families | People, households, individual profiles |
| Import many people | Import People | CSV validation and import preview |
| Track children-ministry screening | Person profile | Staff-verification metadata; government resources are links, not an automated check |
| Review a potential volunteer | Volunteer Requests | Volunteer inquiry and follow-up |
| Add volunteers to teams | Volunteer Teams | Ministry membership/participation |
| Assign people to upcoming services | Volunteer Calendar | Shared shift records, conflict protection, printable month/service roster |
| Organize a gathering | Events & Signups | Event creation, registrations, attendance |
| Prepare a Sunday | Sunday Service | Bulletin Studio, announcements, sermon/service preparation, printable handouts |
| Update public-facing announcements | Announcements | Church calendar integration |
| Handle visitor questions | Messages | Website inquiries |
| Manage approved images | Media Library | Media uploads and selection |
| Check donations | Not active yet | Tithely account/integration and finance roles not implemented |
| Manage live sermons | Future | Streaming workflow not yet fully built |

## Usability and safety findings

1. **Fragmented terminology:** Navigation and homepage used different names for the same function, e.g. Ministries & Scheduling versus Volunteer Planner. Phase 1 makes names more conversational and consistent.
2. **No in-product orientation:** People had to know which screen to open. Phase 1 introduces Find a page, page descriptions, and Help & How-To.
3. **Competing navigation patterns:** Home uses dashboard sections while detail screens use a sidebar. Later phases should consolidate these into one shell after authenticated UX testing.
4. **Workspace selector is not authorization:** Workspace preferences filter visible shortcuts. Implement and verify server-side roles and Supabase RLS before staff rollout.
5. **Training and task success:** Do real usability trials with ministry coordinators and nontechnical users; do not infer accessibility from a successful Next.js build.
6. **Clearance and finance data:** Restrict privileged information and test actual access in API routes as well as the interface.
7. **Printing:** Validate multi-person calendars, Sunday service rosters, bulletin printing on letter paper and real printers.
8. **Save/error feedback:** Standardize form labels, mandatory fields, save confirmation, retry, cancel, and unsaved-change warnings across editors.
9. **Mobile:** Test navigation, text scaling, screen-reader labels, keyboard use, and large touch targets.
10. **Accessibility:** Perform WCAG 2.2 AA review and keyboard/screen-reader usability checks; this work is not completed by CSS styling alone.

## Phased improvements

### Phase 1 — Findability and orientation (implemented on this branch)
- Shared plain-language navigation registry
- Searchable page navigation
- Consistent dashboard tool labels
- In-product Help & How-To with task instructions
- Basic accessible form and card styles

### Phase 2 — Unified daily work (not implemented)
- One authenticated Church Office shell for dashboard and details
- Role-relevant home with next tasks, due work, and recent activity
- Task-first links that open the right form/action rather than a general page
- Consolidated workflow entry points for volunteer request → person → ministry → schedule → screening
- Clear status/ownership fields for follow-ups

### Phase 3 — Easy data entry (not implemented)
- Consistent create/edit drawers and forms
- In-form explanation, progressive disclosure, validation, meaningful error feedback
- Duplicate detection and lookup before creating people/households
- Save and return, cancel, and unsaved changes protection

### Phase 4 — Governance and accessibility (not implemented)
- Explicit role/permission model plus RLS/API tests
- Sensitive-data separation for screening and giving
- Audit trail for privileged changes
- Screen-reader, mobile, keyboard, large-text, and real-person usability tests
- Backup/recovery and deployment rollback exercises

## Test definition of done

Recruit at least one person unfamiliar with the product for each major role. Give them six tasks (find a member, update phone, volunteer assignment, print roster, prepare a bulletin, manage an event). Record whether they completed each task without prompts, errors made, time spent, and confusing labels. Resolve blockers before broad church-wide rollout.

**No claim of 100% universal usability is possible without this testing.**
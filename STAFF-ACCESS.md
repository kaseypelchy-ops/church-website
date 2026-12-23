# Church Office staff access

## Roles

The saved workspace is a navigation preference only. Actual access is enforced at the server and in Supabase RLS, including direct REST requests.

| Role | Access |
|---|---|
| System administrator | All ordinary church operations and staff access management; no automatic pastoral or finance access |
| Pastor | Pastoral cases, prayer requests, confidential notes, read-only people directory, Sunday preparation, sermon writing and media |
| Care team | Assigned shareable care records, visits, follow-ups and linked people/household records; no confidential notes or prayer queue |
| Office staff | Directory, events, volunteer administration and screening, messages, announcements, Sunday planning, media, supplies and general staff tasks |
| Ministry lead | Church-wide ministry coordination, volunteering, handoffs, read-only directory and registration intake; not yet restricted to individual ministry teams |
| Hospitality | Inventory and stock movements |
| Worship | Sunday services, bulletins and media; no private sermon manuscripts |
| Finance | Finance-only role reserved for the separate Giving module, which is on hold |

Each user has one primary role and may have additional roles. Permissions are the union of all assigned roles, not the workspace selection. The primary role is for display. The Pastor role wins if Pastor and Care team are both assigned. No administrator receives confidential access without an explicit grant (except the approved temporary test account). Ministry leads are not yet restricted to individual teams. Caregivers may read only the linked directory rows for assigned care records, which contain contact details. Avoid unnecessary sensitive details in those records.

## Provision an individual account
1. In Supabase Authentication > Users, create or invite the individual and complete email verification; do not share passwords or reuse the existing administrator login. Staff Access does not send invitations or manage passwords.
2. Sign in with a system administrator account, open **Staff Access** in Church Office and click **Authorize account**.
3. Enter the exact email of the verified account, display name, one or more roles, and active status. Save. The person can now sign in with their own credentials.
4. To revoke access, edit the account and set Disabled. Roles and active status are checked on each protected request. Removing a secondary role revokes its permissions unless another remaining role grants them. Existing open pages may still show previously fetched data until refreshed.
5. A system administrator cannot change their own role or deactivate their own account via the UI. Use a second authorized system administrator for that change. Access changes are recorded in an append-only log.
6. The existing shared administrator keeps explicitly approved temporary pastoral test access. Use fictional records only until individual pastor accounts are ready. Click **Revoke test access** on that account once ready, then verify it cannot see pastoral records. This action retains ordinary administrator access and cannot be undone through the app.
7. Giving is intentionally not enabled: the separate giving schema and finance access roster are not deployed. Finance role alone grants no financial records.

## Migration
The migration copies current event administrator accounts into the new access roster; preserves the existing explicitly granted pastoral testing access; replaces ordinary module RLS policies and guarded RPC checks; and establishes the access-change audit log. Apply the migration before deploying application code, so the existing admin account is not locked out. Verify the system admin's role, then test every role with fictional records. Do not create real pastoral notes under a shared account.

Run `npm test`, `npx tsc --noEmit`, and `npm run build`. The tests exercise production-schema migrations using isolated PGlite, role/read/write restrictions, privileged RPCs, role revocation and audit history. No production data is copied into test fixtures.

The multi-role migration adds secondary-role arrays without changing existing primary roles. Existing role history is preserved; new audit entries show all assigned roles. Apply the database migration before deploying the new Staff Access page.

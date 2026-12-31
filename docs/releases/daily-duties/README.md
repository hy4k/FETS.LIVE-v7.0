# FETS.Live · My Desk daily duties

This change replaces the Overview welcome panel with Daily duties. The current desk route, Applications, My time, personal actions, saved messages, notebook and shortcuts remain. The component matches the December PersonalDesk.tsx release. Never push the older app baseline to production as part of this change.

## Daily use

Open My Desk, confirm the centre and date, then select one person for Front office, Admin and Lab. Open a task title for instructions. Log time records the assigned person and current Indian time. Tap the time or pencil to correct it, add another time, change the duty or delete it. Changing the role assignment afterwards preserves the recorded person's name. Use the existing visitor and monitoring logs for candidate details and required compliance records. Do not put personal candidate data in this list.

Team breaks appears under the duties. The proposed staggered starts in IST are 10.00, 10.15 and 10.30 am, 12.30, 1.00 and 1.30 pm, then 3.30, 3.45 and 4.00 pm. Edit any start and duration. The initial durations are 15, 30 and 15 minutes respectively. Confirm cover and end each break before starting the next.

## Storage and access

The FETS.Live Supabase migration 20261231004705_desk_daily_duties is already installed. Do not apply it again. The SQL is supplied for review or a disposable copy with the same operational schema. The private table blocks direct access by design. Only the authenticated RPC grants checked access. Active staff at that centre or rostered there on the selected date can edit the shared plan. A centre admin or global super admin can confirm same-centre cover for staff without a roster entry. This does not change the roster. Confirmed D, E and HD are working shifts.

Opening today's board for a centre creates the initial list if missing. Every accepted change saves a new revision with centre, date, task details, team, times, break plan, actor and server timestamp. Opening other dates reads their saved list without creating empty records. Use Save daily list on an untouched date or make a change to save it. New dates start from defaults. Dates that no one opens or plans do not have an automatic background entry. There is no production local-storage fallback. Data refreshes on focus and every 30 seconds when idle. A conflicting or failed save requires a reload. Earlier revisions remain in storage.

## Release

Use a copy of the current private release. Verify its running index and the expected PersonalDesk.tsx SHA-256 of 6f23dd4da85f1dcc719a4f40c0eaf915f4aa0c7fa38680c79dfc3d1550693164. Copy duties/ into fets-point/src/desk-workspace/duties/ and run git apply --check followed by git apply with my-desk.patch at the release root. The branch stores the duties at their destination and the patch in docs/releases/daily-duties. The ZIP keeps them together. Avoid copying the remaining branch source over the release. Use the existing Supabase client and deployment settings. Build and test on a separate copy. Daily duties is enabled by default. VITE_DESK_DUTIES=false restores the old panel on rebuild. For immediate rollback keep the preceding image and release pointer together. Retain the separate history table.

Before switching traffic verify the build, access from two signed-in test accounts at each centre, conflicting edits, refresh persistence and the unchanged desk sections. Keep credentials and deployment logs private. The standalone practice preview uses fictional names and volatile memory only. It does not connect to Supabase.

## ZIP tests

On supported Linux, run npm install --legacy-peer-deps then npm test. Tests use PGlite with isolated PostgreSQL fixtures and Chromium at widths of 320, 390, 820 and 1366 pixels. npm run build regenerates the standalone practice page. Production source and secrets are excluded.

## Rebuilding from the archived release

The current archive omitted the FETS.AI workflows.ts module. In the isolated staging copy, only its two file patches were applied, in order, from docs/releases/2026-12-25-fets-ai-work-assistant.patch and docs/releases/2026-12-25-glass-support-workspaces.patch on the December release branch at f49df98c. The restored module SHA-256 is 8d72ef5cff48cebff331a754bf208b94a6e58f76de2d7f5272be620632ff27a7. The archive also lacked tsconfig.app.json and a matching root lockfile. Staging used the repository's app TypeScript configuration and resolved the dependency manifest in an isolated Node 22 container. Preserve the resulting staged lockfile in the private release. Never deploy the older repository checkout wholesale.

The VPS staging rebuild also restored ten missing stylesheets and the Quick Access and Help Desk modules. Seven original CSS files came from the pinned December branch. The remaining styles and workspace-tools files came from the same December FETS.AI work assistant and glass support workspaces patches. Keep these supporting files in the private release archive.

## Repository tests

From docs/releases/daily-duties, run npm install --legacy-peer-deps and npm test. Tests use the component and migration directly from this branch. Do not publish the generated sample HTML in the production app.

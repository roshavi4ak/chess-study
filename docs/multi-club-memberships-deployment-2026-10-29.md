# Multiple club memberships — 29 October 2026

Site: https://shah.belovezem.com

Build `jXZHcchLEDwwj323maHeM` replaced `7SyJvY3fTlzQKiIRT5N0f` at 12:19:50 UTC. The update deploys 32 scoped files while preserving existing production dependency versions, Chessnut features and mistake review.

## Behavior

- Both coaches and students can belong to several clubs. The owner checks all applicable clubs per account at `/bg/admin/clubs` (or the English equivalent). The account's coach/student role applies in each assigned club.
- The **Active club** selector beneath the navigation chooses the club used for coach views, homework, teams, goals, tournaments and leaderboards. It is available on desktop and mobile and shows the current club even when there is only one choice. Switching away from a child-specific coach page or edit form returns to the coach dashboard.
- Accounts keep one progress history, puzzle rating, level placement and personal league tier. Club comparisons include all the club's members regardless of their current active selection. Weekly promotion writes are deduplicated for children who qualify through several clubs.
- A student joining another club gains an additional membership and selects it as active. Their other memberships, existing team rosters and progress remain. Coaches continue to be appointed by the site owner.
- Removing a student from the selected club removes only that membership and its saved team roster entries. Other club memberships and progress remain. Removing the active membership selects a remaining club when possible.
- Admin membership replacement, joining, removal and active-club changes serialize on the relevant user row. Server-side checks reject selection of unassigned clubs. Authentication rebuilds the membership list from the database and validates the stored active preference.
- Races and duels retain their hosting club even after the host switches clubs. Viewing, joining, starting, submitting and creating a rematch require appropriate membership; membership in another club does not grant access.

## Existing data

All **31 user rows and their existing preferences were preserved**. The **24 existing assignments across two clubs** were copied into the new membership table exactly. No one was automatically added to another club; the seven accounts without membership remained unassigned. The previous user instruction to manage assignments manually still applies.

The reviewed migration adds `ClubMembership` with a unique `(userId, clubId)` key, a club index and foreign keys, plus nullable `PuzzleRace.clubId`. Existing races were associated with their host's existing club. `User.clubId` is retained as the preferred active club; authoritative access now comes from memberships.

Migration checks compared complete before/after hashes and counts for eleven existing tables, excluding only the newly added race club field. An additional guard verified exact correspondence between existing user assignments and new membership rows. The app was stopped briefly during the transactional conversion so the old editor could not race the migration. Only the app was recreated; PostgreSQL's container identity and start time are unchanged.

`scripts/backfill-club.ts` now leaves user memberships unchanged **by default**. `--records-only` remains a supported explicit alias. Intentional bulk assignment requires the explicit `--include-users` option, which was not used for this mixed-club installation. No backfill command needs running after this deployment.

## Verification

- All **361 regression tests** passed on Linux, including six English/Bulgarian membership-form and selector tests.
- **17 distinct PostgreSQL persistence checks** passed against an isolated restored production backup: ten membership/isolation/race checks and seven existing challenge checks. They cover shared students whose selected club differs from the coach's, adding memberships idempotently, retained rosters, foreign-club rejection, removing one or every student membership, admin-only management, correct counts and frozen race ownership.
- ESLint over `src` and `scripts`, TypeScript, the production build and **1,586 literal translation-key checks** passed.
- Staging used an owner fixture with **two** memberships only in the isolated database. The real authentication endpoint returned both memberships and a valid active club. Both localized admin pages rendered checkbox controls; coach views and signed-out protection passed.
- Staging and live HTTPS checks passed for twelve public pages, both authenticated admin pages, both coach dashboards, invalid invite handling and **22 linked JavaScript/CSS assets**. Production session checks matched the preserved membership rows.
- The signed-in live browser rendered 31 account membership fieldsets and 62 club checkboxes. Desktop and 390-pixel mobile checks had no horizontal overflow; the browser reported no console errors. No production membership edits were made during browser verification.
- The app is healthy with zero restarts. The isolated restored database and its temporary data were removed after verification.

Run the focused suites with `npm run test:clubs` and `npm run test:clubs:db`. Database tests require `CLUB_TEST_DATABASE_URL` pointing to an isolated localhost database whose name ends in `_test`; they reject application/production URLs.

## Artifacts and recovery

Deployment directory: `/srv/sites/shah.belovezem.com/multi-clubs-20261029`. It retains the tested source, scoped overlay, before/after source hashes, reviewed schema diff and data-copy SQL, test/build/staging/live logs, activation scripts, final verification report and `release-before`.

Private backups: `/srv/sites/shah.belovezem.com/backups/20261029-multi-clubs`. The custom-format dump was restored successfully for the rehearsal; the directory also retains the original source archive, checksums and dump contents.

For application rollback, preserve the active release under a unique path, restore a copy of this deployment's `release-before` to `/srv/sites/shah.belovezem.com/release`, and recreate only the app with `sudo docker compose -f /opt/websites/compose.shah.yml up -d --no-deps --force-recreate app`. Restore source files separately from the private source archive if required. Keep the additive schema, membership rows and all later activity; do not restore the old database over subsequent work. While using the old single-club application, avoid membership edits until the multi-club release is restored.

The feature remains uncommitted locally, along with the earlier clubs work. A future deployment from Git HEAD alone would omit these features; include the complete current feature sources when preparing that release.

# Shared club competitions and goals — 29 October 2026

Site: https://shah.belovezem.com

Build `FSulY5t1m-qRGQA1xKAWd` replaced `jXZHcchLEDwwj323maHeM` at 13:15:53 UTC. The release contains 25 scoped source, schema, test, translation and package files. Existing production dependencies, multiple account memberships, Chessnut and mistake-review features were preserved.

## Using the feature

The coach's **Отбори и цели** page (`/bg/coach/teams`) now plans across every club they coach, independently of the navigation's active-club selection. Saved roster, competition and goal forms each have **Участващи клубове** checkboxes. Select any combination of coached clubs; at least one is required.

For a competition, selecting several clubs combines their eligible children without duplicating an account. **Отбори по клубове** sets up club-versus-club teams quickly; individual selectors can then move children to any team. Balanced/random splitting, saved rosters and copying previous teams still work. A child belonging to two selected clubs is assigned to one team and can be moved manually. Existing team-count bounds remain unchanged.

Goals can use the same multi-club selection. One shared goal is visible from every participating club, and its progress is calculated from the union of their current eligible students. Dual members contribute once. Items show their participating club names. Existing items retain their original scope; edit an item and select another club to share it.

## Access and data

- Creating a shared item requires coaching every selected club. Editing, deleting, moving challenge members and adding hand points require coaching every club already participating in that item. A coach cannot narrow another club out of an item to gain edit rights.
- Published shared standings and goal totals are visible to participating clubs. A coach of only one participating club has read-only access and cannot see other clubs' individual contribution values. Students receive their own contribution; peers' individual values stay hidden.
- Saved rosters can contain children from several selected clubs. Removing one account membership preserves a shared roster while that child still belongs to another participating club. Removing the last overlap removes the saved roster entry while keeping account progress.
- Edits preserve retained team IDs, bonuses and underlying activity records. Omitting club IDs in an update preserves its existing scope; explicit changes replace it after authorization. Student choices and later member moves are checked against the item's selected clubs, rather than the coach's entire roster.
- Three link tables (`ClubTeamClub`, `TeamChallengeClub`, `ClubGoalClub`) represent participation. Legacy clubId columns remain for compatibility. The additive migration copies each existing item's original club into its link table; it does not automatically broaden sharing.

At activation, all **31 users**, **30 account memberships**, existing rosters, challenge, goal and other stored records were unchanged. The original challenge and goal each gained one corresponding scope link. Complete before/after hashes and counts matched across twelve existing tables. The old app was paused briefly during the transaction to avoid concurrent writes from the previous editor; only the app was recreated. PostgreSQL's identity and start time remained unchanged.

## Validation

- All **371 regression tests** passed on Linux, including ten new English/Bulgarian shared-form checks.
- All **27 isolated PostgreSQL checks** passed: ten shared-scope checks plus seventeen existing membership/challenge persistence checks. Coverage includes mixed teams, 60-point combined totals versus 40/50-point individual club totals with a dual member, sharing visibility, forbidden foreign clubs, one-club coaches' read-only access, retained IDs/bonuses/progress and roster retention on membership removal.
- ESLint over `src` and `scripts`, TypeScript, all **1,590 literal translation-key checks**, and the production build passed.
- A private restored production database rehearsed the exact migration and passed Prisma's schema-sync check. Synthetic shared competitions, a shared goal, students from both clubs, a dual member and a limited coach existed only in that isolated copy.
- Staged HTTP checks verified child visibility from either club, shared edit forms for the two-club coach and rejected edit routes for the one-club coach, in both languages.
- Staging and live HTTPS checks passed for twelve public pages, both localized team-planning pages, challenge views, signed-out protection and **21 linked JavaScript/CSS assets**.
- The signed-in production browser confirmed three club pickers containing Белозем and Чирпан. Selecting both clubs expanded student choices and enabled the club-splitting button; it produced the expected team names and allowed individual assignments. No production test item was saved. Desktop and 390-pixel mobile checks had no horizontal overflow or console errors.
- The application is healthy with zero restarts. The isolated database was removed. Task-owned dependency/build copies were removed after checking that both retained releases are self-contained; source, checksums, logs and backups remain.

Focused commands: `npm run test:shared-clubs` and `npm run test:shared-clubs:db`. Database tests require `SHARED_CLUB_TEST_DATABASE_URL` to reference an isolated localhost database ending in `_test`; they reject application/production database URLs.

## Recovery and retained artifacts

Deployment: `/srv/sites/shah.belovezem.com/shared-clubs-20261029`. It retains the tested source, source overlay, SHA-256 before/after manifest, schema diff/data-copy SQL, checks and activation logs, scripts, verification report and `release-before`.

Private backup: `/srv/sites/shah.belovezem.com/backups/20261029-shared-clubs`. The custom-format dump was successfully restored for the rehearsal. Source archive, dump contents and checksums are retained too.

For an application rollback, preserve the active release under a unique path, copy this deployment's `release-before` back to `/srv/sites/shah.belovezem.com/release`, and recreate only the app using `/opt/websites/compose.shah.yml` with `up -d --no-deps --force-recreate app`. Restore source separately from the private source archive if needed. Keep the additive tables and subsequent user activity. Avoid editing shared items in the older single-club team editor until the shared-scope release is restored; do not overwrite later work with the old database dump.

These changes and the earlier club features remain uncommitted locally. A future Git-only deployment must include the complete current feature sources rather than the older HEAD alone.

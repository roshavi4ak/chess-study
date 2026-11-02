# Clubs deployment — 29 October 2026

Site: https://shah.belovezem.com

The reported `/bg/admin/clubs` 404 came from an incomplete feature deployment. The previous production route manifest contained no admin or club routes, and the production source had no admin page. The local multi-club feature was still uncommitted. The URL and locale prefix were correct.

Build `7SyJvY3fTlzQKiIRT5N0f` replaced `txrbHKqhRoSl0ewN73cvb` at 11:43:37 UTC. The release contains 58 scoped source, schema, translation, script and package files. Production dependency versions and all existing Chessnut and mistake-review changes were preserved. Only the Clubs translation namespace and the clubs test script were merged into the production message/package files.

## Membership and existing records

The user's explicit instructions supersede the earlier proposal to bulk-assign users:

- Existing homework, saved teams, challenges, club goals and tournaments belong to **Белозем**. At migration time there was one homework assignment, one challenge and one goal; no saved teams or followed tournaments existed.
- **No user membership was assigned automatically**, including either coach. All 31 User rows were unchanged during migration. The owner assigns users manually on `/bg/admin/clubs`.
- Later browser inspection showed the owner's manually created Чирпан club and manual membership assignments. These subsequent changes must be preserved; do not rerun checks that expect all memberships to remain empty.

`scripts/backfill-club.ts` now supports `--records-only`. The records-only mode was rehearsed twice against an isolated restored copy, with no user assignments on either run. **Do not run the old unflagged backfill command for this installation:** its original default also assigns users, contrary to the user's instruction. The production migration and initial records assignment are already complete; no backfill needs running again.

## Database and verification

A reviewed Prisma schema diff added the Club table, six nullable clubId columns and their indexes/foreign keys. The global tournament unique index was replaced with its club-specific equivalent. The migration and records assignment ran in one transaction with a bounded lock timeout. Before/after hashes compared every existing field except clubId across User and the five club-owned tables; row counts and hashes matched. An in-transaction guard required every user membership to stay null. There was no reset, table/column deletion or progress rewrite.

Verification evidence is retained on the VPS:

- The full 355-case regression run passed 353 cases; its only two failures were navigation fixtures missing the new club-access boundary. After updating that fixture, all 44 navigation checks passed locally and on Linux, covering both previously failing cases. The screen-board test mock also retains its required reset method.
- Seven real PostgreSQL persistence tests passed against a separate PostgreSQL container restored from the production backup. Prisma confirmed that the rehearsed schema matched the intended schema.
- All 1,582 literal translation keys passed in English and Bulgarian. ESLint over src and scripts, TypeScript and the production build passed. Root-wide lint was stopped while processing bundled card previews under docs; those generated bundles were outside the application lint run.
- Staging and live HTTPS checks passed for twelve public pages, both authenticated owner admin pages, signed-out admin protection, the unassigned owner's coach-to-admin redirect, invalid invite handling and nineteen linked JavaScript/CSS assets. These initial checks explicitly verified zero assigned users.
- The real signed-in browser subsequently rendered the Bulgarian club administration and account forms, including the user's manual changes, without horizontal overflow. No browser membership changes were performed by the agent.
- The app is healthy with zero restarts. Only the app service was recreated; PostgreSQL's container identity and start time are unchanged.

## Retained artifacts and recovery

Deployment directory: `/srv/sites/shah.belovezem.com/clubs-fix-20261029`. It contains the source overlay, per-file before/after SHA-256 manifest, tested source, migration, build/test/staging/live logs, activation scripts, verification report and `release-before`.

Private backup directory: `/srv/sites/shah.belovezem.com/backups/20261029-clubs`. It contains the pre-deployment custom-format database dump, validated restore contents, source archive and checksums. The dump was successfully restored for the rehearsal.

For application rollback, first preserve the active release under a unique path, restore a copy of `release-before` to `/srv/sites/shah.belovezem.com/release`, then recreate **only** the app with `sudo docker compose -f /opt/websites/compose.shah.yml up -d --no-deps --force-recreate app`. The original source is available in the private source archive. Leave the additive schema, memberships and all subsequent student activity in place; restoring the old database would discard the user's manual assignments and later activity.

The multi-club feature and these notes remain uncommitted locally. A future deployment made solely from the current Git commit would omit this feature again; preserve/include the scoped changes when preparing that release.

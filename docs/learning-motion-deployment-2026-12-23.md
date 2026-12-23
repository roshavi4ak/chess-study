# Moving lessons and easier puzzles deployment — 23 December 2026

Site: https://shah.belovezem.com

Source: commit `a51b182`. Build `QKOYgu1yKdehAfykT8yCZ` replaced `VhqTIzhZ62leKyiORXZKc` at 20:02 UTC. 52 files were overlaid on the production source after their previous hashes matched. Features are described in [learning-motion-2026-12-23.md](learning-motion-2026-12-23.md). The family accounts code in the same commit was already live since 20 December.

## Database

No change. The `20261220*` migrations were already applied, and a comparison of a restored production dump with `prisma/schema.prisma` found no differences.

## Verification

- On the server: 487 tests (483 pass, 4 skipped), 2,381 translation keys, ESLint, TypeScript and the production build passed.
- Staging on a restored copy of the database passed smoke checks signed in as a coach, a student and a parent.
- Live: smoke checks and external HTTPS checks passed, and the app is healthy with zero restarts. Signed-in pages were checked on staging only.

## Recovery

Backup: `/srv/sites/shah.belovezem.com/backups/20261223-learning-motion` (database dump, previous `source` and `release`, config, SHA256SUMS, `VERIFIED`). The build workspace was deleted after activation.

For application rollback, run these steps through `site-change-guard`: extract `release` from `site-before.tar.gz` to a new path, move the active release aside, move the extracted one to `/srv/sites/shah.belovezem.com/release`, then recreate only the app with `sudo docker compose -f /opt/websites/compose.shah.yml up -d --no-deps --force-recreate app`.

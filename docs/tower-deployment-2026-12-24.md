# Lamya's Tower and story bookshelf deployment — 24 December 2026

Site: https://shah.belovezem.com

Source: commit `04fcb98`. Build `U0Qbdy8X94yUcNab-BdDE` replaced `QKOYgu1yKdehAfykT8yCZ` at 06:24:53 UTC. 57 files were overlaid on the production source after their previous hashes matched. Features: [monster-tower-2026-12-24.md](monster-tower-2026-12-24.md) and [story-bookshelf-2026-12-23.md](story-bookshelf-2026-12-23.md).

## Database

Migrations `20261224000000_add_tower_play_kind` and `20261224010000_add_tower_climb` were applied in one transaction. They only add the enum value `PlayKind.TOWER` and the table `TowerClimb`. On the staging copy, the result matched `prisma/schema.prisma`.

## Verification

- On the server: 523 tests (519 pass, 4 skipped), 2,432 translation keys, ESLint, TypeScript and the production build passed.
- Staging on a restored copy of the database passed smoke checks signed in as a coach, a student and a parent, including the tower page as a student.
- Live: smoke checks, external HTTPS checks and the bookshelf in a browser passed. The app is healthy with zero restarts. A signed-in climb was not played on staging or on the live site.

## Recovery

Backup: `/srv/sites/shah.belovezem.com/backups/20261224-tower` (database dump, previous `source` and `release`, config, SHA256SUMS, `VERIFIED`). The build workspace was deleted after activation.

For application rollback, follow the steps in [learning-motion-deployment-2026-12-23.md](learning-motion-deployment-2026-12-23.md) with this backup. Leave the schema additions in place. The old build cannot read `TOWER` play sessions, so if any exist, copy them out and remove them before going back.

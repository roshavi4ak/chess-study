# Watch game and activity homework deployment — 13 November 2026

Site: https://shah.belovezem.com

Application commit: `18e3b4cdaf07aa4591acbc36782076f88e83d0ff` (feature commits `b253ebc` activity homework and `18e3b4c` watch game).

Build `Y_x_QIE_R7NKGBRxFjEgP` replaced `Xto3BYAhLOPupezASTG88` at 12:41:41 UTC. Seventeen source, schema, migration, translation and test files were overlaid on the production source after their previous hashes matched the last deployment's recorded state. The production `package.json` and lockfile were kept; the only local package change is a new test script. Dependencies were installed fresh with `npm ci` from the production lockfile in an isolated build container.

## Contents

- **Watch a game** (`/watch`, linked from the coach dashboard): load a PGN or FEN (pasted or from a `.pgn` file) and step through it with the class — move list, autoplay, keyboard navigation, board flip, arrows and circled squares (right-click, or Pen mode for touchscreens), PGN comments and "Open Lichess analysis" for the current position.
- **Activity homework**: coaches can assign recorded activity sessions (puzzle streak, coordinates, bot games, solo chess, notation, level practice, mini-games, races, duels).

## Database

Added the enum value `AssignmentKind.ACTIVITY` (`ALTER TYPE ... ADD VALUE IF NOT EXISTS`) — additive, no data rewritten. Production has no `_prisma_migrations` table, so the SQL from `prisma/migrations/20261111000000_add_activity_homework` was applied directly after a backup. PostgreSQL's container ID and start time are unchanged.

Backup: `/srv/sites/shah.belovezem.com/backups/20261113-watch-game/chessstudy-before.dump` (custom format, 20 MB, `pg_restore -l` listing verified, SHA256SUMS alongside).

## Verification

- All 386 Linux regression tests, 1,640 literal translation-key checks, ESLint over src and scripts, TypeScript and the Next.js 16.3.8 production build passed.
- Staging and live HTTPS checks passed in English and Bulgarian: public pages, the watch page, the coach dashboard link, the activity option on the homework form, four existing homework edit forms, signed-out protection and all 23 linked JavaScript/CSS assets. Checks used the existing coach session and submitted nothing.
- The live Bulgarian watch page loaded a PGN in the browser; navigation and the Lichess link worked. The app is healthy with zero restarts.

Follow-up fix: a PGN without a Date tag showed `????` in the info line (chess.js placeholder). Commit `dec7eb1` was deployed the same way as build `ZATRJ_w_B_fr5Dz2xKq4S` at 12:56:11 UTC (two overlaid files, all 386 tests and the same staging/live checks passed, app healthy with zero restarts, no schema change). Its directory is `/srv/sites/shah.belovezem.com/watch-fix-20261113`; its `release-before` is the watch game build above.

## Recovery

Deployment directory: `/srv/sites/shah.belovezem.com/watch-game-20261113`. It retains the overlay, before/after manifest, commit, source rollback archive (`source-before.tgz`), tested source (build dependencies removed), build/staging/live logs, final verification, scripts and `release-before`.

For application rollback, preserve the active release under a new path, restore `release-before` to `/srv/sites/shah.belovezem.com/release`, and recreate only the app with `sudo docker compose -f /opt/websites/compose.shah.yml up -d --no-deps --force-recreate app`. Leave the enum value in place: it is harmless to the old build, and existing ACTIVITY homework would otherwise be invalid.

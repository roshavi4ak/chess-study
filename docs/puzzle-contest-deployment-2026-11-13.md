# Puzzle contest deployment — 13 November 2026

Site: https://shah.belovezem.com

Source: working tree on top of commit `80f6974` (the contest files were not yet committed when deployed; the manifest below pins every file by hash).

Build `BSIfHdcyh8wNNU7mFd4Yo` replaced `ZATRJ_w_B_fr5Dz2xKq4S` at 21:02:46 UTC. 21 source, schema, migration, translation and test files were overlaid on the production source after their previous hashes matched. The production `package.json` and lockfile were kept (the only local package change is the `test:puzzle-contest` script).

## Contents

- **Puzzle contest** (`/race/contest`, linked from the races page for coaches): the coach chooses a rating range, any number of puzzle categories, the number of puzzles (3–40), the time (1–90 minutes) and the tie-break (time of the last clean solve, or fewest tries). Everyone gets the same puzzles, easiest first, and joins with a 4-digit code as in races; children may join late while it runs.
- Only puzzles solved without a wrong move score. A wrong move is taken back and recorded, and the child may try again or move to another puzzle. Every wrong move (position, move played, correct move, try number) and each child's tries per puzzle are stored.
- Projector screen with live standings and "Finish now"; results page `/race/contest/<id>` (coaches of the club only) with standings, a child × puzzle grid, per-puzzle mistake review on a board, and CSV downloads of results and of all wrong moves.

## Database

Migration `prisma/migrations/20261113000000_add_puzzle_contest` — additive only: enum value `RaceMode.CONTEST`, enum `ContestTiebreak`, nullable `PuzzleRace.tiebreak` / `settings`, `PuzzleRaceEntry.tries` (default 0) / `lastCleanAt`, new tables `ContestPuzzleResult` and `ContestMistake`, one index on `PuzzleRace`. Applied directly in one transaction after a backup (production has no `_prisma_migrations` table). The PostgreSQL container ID and start time are unchanged.

Backup: `/srv/sites/shah.belovezem.com/backups/20261113-contest/chessstudy-before.dump` (custom format, 20 MB, `pg_restore -l` listing verified, SHA256SUMS alongside).

## Verification

- Locally: an end-to-end walk-through against a throwaway database — coach setup with two categories, joining by code on a phone-sized screen, a clean solve, a solve after a wrong move, a wrong move then skip, reload restoring progress, "Finish now", tie-break by tries, results page, mistake board, both CSV files, and 404 for a child opening results or CSV.
- On the server: all 394 regression tests (including the new `scripts/test-puzzle-contest.cjs`), 1,737 literal translation-key checks, ESLint over src and scripts, TypeScript and the production build passed in an isolated container.
- Staging and live checks passed in English and Bulgarian: public pages, watch page, race/duel/contest pages, coach dashboard and homework, the race poll API, 404 for unknown contest results/CSV, signed-out protection and 28 linked JavaScript/CSS assets. They used the existing coach session and submitted nothing. App healthy with zero restarts.

## Recovery

Records: `/srv/sites/shah.belovezem.com/contest-20261113` (overlay, manifest, scripts, logs, `source-before.tgz`, `release-before`). The build workspace was outside `/srv/sites` at `/var/tmp/shah-contest-20261113` (tested source without dependencies).

For application rollback, preserve the active release under a new path, restore `release-before` to `/srv/sites/shah.belovezem.com/release` (through `site-change-guard`), and recreate only the app with `sudo docker compose -f /opt/websites/compose.shah.yml up -d --no-deps --force-recreate app`. Leave the schema additions in place: the old build ignores them.

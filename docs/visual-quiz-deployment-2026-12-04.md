# Visual quiz deployment — 4 December 2026

Site: https://shah.belovezem.com

Source: commit `8546754` (feature commit `79c1aea`, plus test fixes `d828219` and `8546754`). Production source already matched this commit for everything else (activity contests, AI game recording, student activity, logical chess). Those were deployed in late November.

Build `vM6uR9XvlWoBcMkB5RV_e` replaced `BUfDycNoQbWkCsNhlk9ZP` at 22:03:55 UTC. 40 source, schema, migration, translation and test files were overlaid on the production source after their previous hashes matched. The production `package.json` and lockfile were kept.

## Contents

- **Visual chess quiz** (`/fun/visual-quiz`): board-reading questions by difficulty and topic from a bundled question bank. Each student's question exposure is stored, so rounds avoid repeats.
- **Coach quiz history** (`/coach/visual-quiz`): which questions each student has seen, filterable by student, difficulty and topic.
- **Homework quiz mix**: coaches can assign a visual quiz as homework, with a chosen mix of questions.

## Database

Migrations `20261204000000_add_visual_quiz_play_kind`, `20261204010000_add_visual_quiz_history` and `20261204020000_add_homework_quiz_mix` are additive: enum value `PlayKind.VISUAL_QUIZ`, new tables `VisualQuizRound` and `VisualQuizExposure`, and nullable `Assignment.quizMix`. They were applied directly in one transaction (production has no `_prisma_migrations` table). The PostgreSQL container ID and start time are unchanged.

Backups:
- `/srv/sites/shah.belovezem.com/backups/20261204-visual-quiz` (21:32 UTC, made by an earlier attempt of this deploy): database dump, site and config archives, SHA256SUMS, `VERIFIED`.
- `/var/tmp/shah-deploy-20261204-FmNb/chessstudy-before-migrate.dump` (22:03 UTC, taken immediately before the migration, `pg_restore --list` checked, SHA-256 alongside).

## Verification

- The first build attempt (`/var/tmp/shah-visual-quiz-20261204.BanPpOiU`) stopped at the tests, so nothing was activated. `scripts/test-play-records.cjs` did not stub the new `@/lib/gameRecordId` import, and `scripts/test-translation-keys.cjs` misaligned `Promise.all` bindings when the array held a plain value. Both are fixed in the commits above.
- On the server: all 435 regression tests (433 pass, 2 skipped), 1,986 literal translation-key checks, ESLint over src and scripts, TypeScript and the Next.js production build passed in an isolated container.
- Staging: the pre-deploy dump was restored into a throwaway PostgreSQL, the migrations were applied, and the new build passed web smoke checks with an authenticated coach fixture (quiz pages in English and Bulgarian, coach quiz history, assignments, contest page, 24 assets).
- Live: the activation smoke checks passed (21 assets). External HTTPS checks returned 200 for public, quiz, logical chess, watch, race and contest pages in both languages, and coach pages redirect anonymous visitors. The Bulgarian quiz renders and plays in a browser with no console errors. The app is healthy with zero restarts.

## Recovery

Records: `/var/tmp/shah-deploy-20261204-FmNb` (overlay, `activation-manifest.json`, build/stage/migrate/activate scripts and logs, `source-before`, `release-before`).

For application rollback, preserve the active release under a new path, restore `release-before` to `/srv/sites/shah.belovezem.com/release` (through `site-change-guard`), and recreate only the app with `sudo docker compose -f /opt/websites/compose.shah.yml up -d --no-deps --force-recreate app`. Leave the schema additions in place: the old build ignores them.

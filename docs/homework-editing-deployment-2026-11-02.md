# Homework editing deployment — 2 November 2026

Site: https://shah.belovezem.com

Application commit: `1240b6a3abf73efad9e6d58b8ae4c2dd0023d35e`. This commit also records the already deployed club features, which were previously uncommitted. Comparing local application files with production before deployment found only the eight homework feature files changed or added; the package difference was script ordering.

Build `Xto3BYAhLOPupezASTG88` replaced `FSulY5t1m-qRGQA1xKAWd` at 14:44 UTC (16:44 Kyiv). Production dependency versions were retained. No database migration was required.

Coaches can edit homework they assigned from the homework list and from current or past homework on student profiles. The editor prefills the recipient, task, target, note and due date. Date and note changes retain existing progress. Task, target and recipient changes recalculate progress from the original assignment time. Existing expired dates can be retained while changing other fields, or extended. Reads and writes enforce the original coach and active club. English and Bulgarian labels are included.

Validation:

- All 380 Linux regression tests passed, including nine homework editor checks covering bilingual prefilling/saving/errors, date extension, retained assignment time and progress, task changes, invalid input and coach/club authorization.
- All 1,593 literal translation-key checks passed. Full source/scripts ESLint, TypeScript and the Next.js 16.3.8 production build passed.
- Staging and live HTTPS checks passed in English and Bulgarian for public pages, signed-out protection, both existing homework edit forms, saved due dates, missing-homework rejection and student-profile edit links. All 17 linked JavaScript/CSS assets returned 200.
- Verification used the existing coach session and submitted no homework changes or student activity. The app is healthy with zero restarts. PostgreSQL's container ID and start time are unchanged.
- The existing Next.js middleware deprecation warning remains. The isolated Linux build avoids the unrelated incomplete local backup TypeScript files.

Deployment directory: `/srv/sites/shah.belovezem.com/homework-edit-20261102`. It retains the source overlay, before/after manifest, application commit, source-file rollback archive, tested source, build/staging/live logs, verification report, activation scripts and `release-before`. Task-owned build dependencies and intermediate output were removed after verifying that both releases are self-contained.

For application rollback, preserve the active release under a new path, restore `release-before` to `/srv/sites/shah.belovezem.com/release`, and recreate only the app with `docker compose -f /opt/websites/compose.shah.yml up -d --no-deps --force-recreate app`. Restore the eight affected source paths separately from `source-before.tgz` and the manifest if needed. Leave the database and subsequent student activity in place.

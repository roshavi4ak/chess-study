# Quiz answer signs deployment — 5 December 2026

Site: https://shah.belovezem.com

Source: commit `1c8accb` (hide check and mate signs in visual quiz answer options). Move options no longer end in `+` or `#`, so the notation does not reveal which move gives check or mate. 5,964 options in the question bank were changed, as well as one hand-written option (`Rf7+` → `Rf7`). The bank generator now leaves the signs off too.

Build `2symWarrvRUVHal1Nm3q9` replaced `vM6uR9XvlWoBcMkB5RV_e` on 4 December at about 22:55 UTC (server time). Three files were overlaid on the production source after their previous hashes matched commit `29b2c90`: `scripts/build-visual-quiz-bank.cjs`, `src/data/visual-quiz-bank.json`, `src/lib/visualQuiz.ts`. There is no database change.

## Verification

- On the server: all 435 regression tests (433 pass, 2 skipped), translation-key checks, ESLint, TypeScript and the Next.js production build passed in an isolated container.
- Activation through `site-change-guard`: the smoke checks passed (21 assets) and the app is healthy.
- The live server bundles contain 0 answer options ending in `+` or `#`. The Bulgarian quiz page returns 200 and plays in a browser.

## Recovery

Records: `/var/tmp/shah-deploy-20261205-quizsigns` (overlay, `activation-manifest.json`, prepare/build/activate scripts, `build.log`, `source-before`, `release-before`).

For rollback, preserve the active release under a new path, restore `release-before` to `/srv/sites/shah.belovezem.com/release` (through `site-change-guard`), and recreate only the app with `sudo docker compose -f /opt/websites/compose.shah.yml up -d --no-deps --force-recreate app`.

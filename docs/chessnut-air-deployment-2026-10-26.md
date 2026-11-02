# Chessnut Air deployment — 26 October 2026

Site: https://shah.belovezem.com

The initial integration was activated at 10:28:06 UTC. Build `--7q-bRziET-Fnrnf7oJB` replaced `p_Ztl4CiW2nUT9fnnAIjQ`.

Only 13 scoped files were deployed from an isolated snapshot of the production source. The Chessnut translation namespace was merged into both languages; existing translations and production dependency versions were preserved. No database schema or data changes were made.

The VPS passed 19 simulated Chessnut tests, 20 existing practice/learning/review checks, 1,417 literal translation-key checks, targeted ESLint, TypeScript and a production build. Staging and public HTTPS checks passed for six English/Bulgarian home, openings and practice pages and all 16 linked JavaScript/CSS assets. The app is healthy with zero restarts. PostgreSQL's container identity/start time did not change. The public browser page exposed Web Bluetooth in a secure context and rendered the connection controls. The user subsequently reported a successful real-board test.

Deployment directory: `/srv/sites/shah.belovezem.com/chessnut-20261026`. It retains the tested source, manifests/checksums, existing-file backup, logs, activation time and `release-before`.

For application rollback, preserve the active release under a new unique path, restore a copy of `release-before` to `/srv/sites/shah.belovezem.com/release`, and recreate only the app service with `sudo docker compose -f /opt/websites/compose.shah.yml up -d --no-deps --force-recreate app`. Restore the four previous source files from `source-before-files.tgz` separately and remove only introduced paths listed in the feature manifest if also reverting source. Keep PostgreSQL and all student activity in place.

## Board hints and completion signal

The follow-up was activated at **11:40:42 UTC**. Build `Epj3Faq3w6LES0uFMcKY-` replaced `--7q-bRziET-Fnrnf7oJB`.

- After two wrong attempts at one student position, restoring the correct setup lights one valid move's departure and destination. Screen arrows continue to show all valid continuations. Correcting the move switches the lights to the selected opponent reply.
- Once the final physical move is confirmed, d4/e4/d5/e5 flash together three times, then turn off. Completion is indicated once per completed line; duplicate reports and review do not repeat the animation. Restart, next line, disconnect and unmount cancel active light timers.
- English and Bulgarian status messages explain each signal.

Only seven scoped files were deployed. All 23 Chessnut tests and 20 regression checks passed on Linux, along with 1,418 literal translation-key checks, targeted lint, TypeScript and the production build. Staged and live checks again passed for six routes and 16 JavaScript/CSS assets. All seven deployed source hashes matched. The app is healthy with zero restarts; PostgreSQL's identity/start time remained unchanged. No test submitted student activity. These new physical light signals remain for the user to verify on their board after refreshing and reconnecting.

The follow-up's tested source, checksums, existing-file backup, build/staging/live logs and previous release are retained in `/srv/sites/shah.belovezem.com/chessnut-feedback-20261026`. To roll back just the hint/completion update, use that directory's `release-before` and `source-before-files.tgz` with the application-only procedure above. No new source paths need removal for this follow-up.

## Revised flash patterns

Activated at **12:16:09 UTC**. Build `Y84mcvYsJDdIDC94SNR_W` replaced `Epj3Faq3w6LES0uFMcKY-` after the user confirmed the prior signals worked on the board.

- Completion: the four centre squares flash ten times, then turn off.
- Hints: the suggested move's start/destination flash five times, then stay lit until the next move.
- Wrong move: the correction squares flash three times, then stay lit until the position is restored.

The 220 ms on/off timing is retained. Moving, correcting, reviewing, starting another line, disconnecting or leaving the page interrupts obsolete patterns. Duplicate reports do not restart them. Hint timing still begins only after the second wrong attempt and restoration of the position.

All 26 board tests passed locally and on the VPS, including exact command sequences, final steady lights, ten completion pulses, duplicate-report handling and cancellation. The VPS also passed 20 regression entries, translation checks, lint, TypeScript and the production build. Staged and public HTTPS checks passed for six pages and 17 linked JavaScript/CSS assets. All five deployed source hashes matched; the app is healthy with zero restarts. PostgreSQL's identity/start time is unchanged.

Deployment directory: `/srv/sites/shah.belovezem.com/chessnut-signals-20261026`. This application-only update preserves production dependencies and merges only the Chessnut translation namespace. Its `release-before` and `source-before-files.tgz` retain the previous working signals for rollback using the procedure above. No schema or student records were changed by this deployment.

## Animal bots, endgames, beginner activities, Play and mini-worlds

Activated at **13:20:19 UTC**. Build `eev4TvHrg7itVurP22ByO` replaced `Y84mcvYsJDdIDC94SNR_W`.

Board input and lights now support animal bot games, endgame practice, beginner micro-lessons/practice/tests, Lichess AI games in Play, and all three mini-world types. Shared connections survive exercise remounts within levels, endgames and worlds. Piece-identification tasks support lifting and replacing a piece. Kingless mini-worlds use their own rules, with apple/star squares shown through the lights. Lichess moves are sent once, wait for acknowledgement or stream confirmation, preserve newer AI replies and ignore retired game responses. The 10/5/3 flash patterns are retained.

Deployed 22 scoped files (four new), after comparing all 14 existing activity/protocol files against the production baseline. The package change adds the new activity tests to `test:chessnut`; production dependency versions are unchanged. Only the Chessnut message namespace was merged. No migration or dependency installation was required.

Validation passed on the VPS: **39 board tests, 127 training/opening/review regression tests**, 1,416 literal translation-key checks, targeted ESLint, TypeScript and the production build. Staging and public HTTPS checks passed for 20 English/Bulgarian routes and all 25 linked JavaScript/CSS assets. All 22 deployed source hashes match. The app is healthy with zero restarts; PostgreSQL's container identity and start time are unchanged. Tests used simulated Bluetooth, mocked Lichess/engine boundaries and mocked progress writes; they created no games or student activity.

Read-only live browser checks confirmed the Bulgarian connection panel in animal games, endgame practice, Play and a rook mini-world. Mobile layout at 390 × 844 had no horizontal overflow; the endgame view was also checked at 1440 × 900. The browser reports a secure context with Web Bluetooth available. No Bluetooth chooser or hardware command was invoked. Beginner activity behavior is covered by the real-component tests; the new integrations still need the user's physical-board check.

Deployment directory: `/srv/sites/shah.belovezem.com/chessnut-activities-20261026`. It retains the tested source, manifests/checksums, before-source archive, logs and `release-before`. The activation script includes an app-only rollback, and `verify-source.py rollback` verifies/restores existing paths and removes only unchanged introduced source files. Preserve all student data when rolling the app back.

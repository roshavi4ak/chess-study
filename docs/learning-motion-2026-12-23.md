# Moving lessons, characters and easier puzzles (23 December 2026)

Built on the usage check of the same month: new children solved only about a quarter of their first ten puzzles, and children stop more often after a wrong answer. Nothing here changes the database.

## What was added

1. **Easier puzzles.** Default target 300 below the child's rating; about one puzzle in five is 300 harder than that, so near the child's own level. New children start at 800 unless Lichess knows them well. See `src/lib/puzzleDifficulty.ts`. Rows saved with the old automatic setting follow the new default; coach-locked rows and the "hardest" choice are kept. Leaderboard points stay full down to 500 below the rating.
2. **See what happens.** After a wrong move the board plays the move, frames the piece that punishes it, plays the reply and lets the lost piece fall. `src/lib/mistakeStory.ts` decides what may be said, `src/hooks/useMistakePlayback.ts` plays it, `src/components/MistakePlayback.tsx` draws it.
3. **Characters.** `src/components/Character.tsx`: Lenny (sloth), Leo (lion) and the six chess pieces, Rook Toni among them, with moods idle, wave, think, cheer and comfort. In the mini-games each piece presents its own world (`worldCharacter`); Leo presents Capture Island and Checkmate Castle.
4. **Celebrations and sounds.** `src/components/Celebration.tsx` and `src/lib/sounds.ts` (made in the browser, no sound files).
5. **Continue path.** `src/lib/continuePath.ts` picks the order: homework, reviews, new line, puzzles, level, game. `src/components/ContinuePath.tsx` shows it on the dashboard.
6. **Moving lessons.** `lessonIdea` in `src/lib/microLessons.ts` and `src/components/LessonIdeaOverlay.tsx`: beams, chain and door. New lesson "Open the door" for Rook 2. Lessons can be read aloud.

## Rules to keep

- The board is still while the child thinks. Things move only after a move.
- A mistake message says a piece is lost only when the board proves it, and never mentions the right move. When unsure it says only that there is a stronger move.
- Every animation class starts with `fx-`. One rule in `globals.css` switches all of them off for "Moving pictures" in the sound menu and for the device's reduced-motion setting.
- Races and contests stay silent (`quiet` on `QuickPuzzleBoard`), because many children play in one room.
- With a Chessnut board, mistakes are not played out on the screen, because the real pieces have to be put back by hand.
- Reading aloud uses the voices on the child's device. Without a Bulgarian voice the button is replaced by a short note.

## Tests

`scripts/test-mistake-playback.cjs`, `scripts/test-learning-motion.cjs`, and the updated puzzle difficulty, submission, navigation and attempt review tests.

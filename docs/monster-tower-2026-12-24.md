# The Lamya's Tower (2026-12-24)

`/fun/tower`: a child leads Pip the Pawn up a tower and beats monsters from Bulgarian folk tales with chess tasks. Signed-in children only, because the climb is saved.

**Not deployed yet.** The next deploy must run two new migrations: `20261224000000_add_tower_play_kind` and `20261224010000_add_tower_climb`. They only add a play kind and a table. They were tried on an empty copy of the current structure, and the result matched `schema.prisma`.

## Rules

- **Map:** eight floors. The child chooses a path through fights, the owl (chess history quiz), the opening book, campfires and a chest.
- **Cards in a fight:** puzzle, puzzle streak (up to 5), solo chess, opening, visual chess quiz (3 questions), find the square. The card just played rests for one turn. Each monster has a weak spot that is hit twice as hard.
- **Friends:** a beaten monster lets the child invite one friend, who makes some cards stronger.
- **A fall:** the child tries the same fight again. On level 6 the tower starts again.

| Level | Puzzles | Towers | What is new |
| --- | --- | --- | --- |
| 1 Pawn | 400-700 | 1 | No clock, first moves of 5 openings |
| 2 Knight | 700-1000 | 1 | Squares without letters and numbers, clock in solo chess, whole opening lines |
| 3 Bishop | 1000-1300 | 2 | Clock on everything, the puzzle type is secret, monsters with tricks |
| 4 Rook | 1300-1600 | 2 | Openings from memory and with Black, a wrong move costs a heart |
| 5 Queen | 1600-1900 | 3 | No hints |
| 6 King | 1900+ | 3 | A fall starts the tower again, every monster has a trick |

Letters and numbers are hidden only in "find the square". Each puzzle is harder than the one before, and the types change (up to 24 types on a level).

## Where things are

- **Rules:** `src/lib/tower.ts` (no React and no database). Puzzle choice: `src/lib/towerPuzzles.ts`. Task content: `src/lib/towerKit.ts`.
- **Openings:** `src/lib/towerOpenings.ts`, 9 openings with 3 lines each and a tip for each move. The lines are legal, but **a coach has not checked the choice of lines and the tips yet.**
- **Screens:** `src/components/tower/`. Pictures: `public/img/tower/`. Texts: `Tower` in `messages/*.json`.
- **Saving:** `src/app/actions/tower.ts`. The climb is one row in `TowerClimb` and is checked before use. A beaten monster is a play `tower:<level>:<monster>`, a finished tower is a play `tower:<level>`. Both count as finished Play & learn activities and show on the coach's student page. Ratings do not change.
- **Animations:** they stop when animations are switched off, like everywhere else (`fx-` classes).

## Tests

- `node --test scripts/test-tower.cjs`: all six levels are climbed by a simulated child, in addition to the openings, the texts in both languages, the server and the screens. The 327 puzzles in `scripts/test-support/tower-puzzles.json` come from the public Lichess puzzle database (CC0).
- A longer simulation with 5,405 Lichess puzzles, 8 climbs for each setting: a child who solves everything passes every level in about 4-14 minutes of solving. At 85% right, levels 1-5 are always passed and level 6 in 7 of 8. At 60% right, levels 1-4 are always passed and levels 5-6 never.

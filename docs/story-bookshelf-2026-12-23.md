# Play & learn as a story bookshelf (2026-12-23)

`/fun` shows its 18 activities as picture books on four shelves: play, solve, learn, my club.

- **Shelves:** `src/lib/storyShelves.ts` lists the books, links and pictures. To add an activity, add a book there and its `<key>Title` and `<key>Text` under `FunHub` in both message files.
- **Open book:** `src/components/StoryBook.tsx` shows the child's next task, from the same `buildContinuePath` as the dashboard, and up to two other tasks to turn to. A visitor, or a child whose tasks cannot be loaded, gets the mini-games, the animals and the puzzle streak.
- **Shared words and links:** `src/components/useStopText.ts`, moved out of `ContinuePath.tsx`.
- **Ribbons:** the streak and square records, the number of animals beaten and the number of tower levels passed hang on their books.
- **Tower (2026-12-24):** The Lamya's Tower is the first book on the "play" shelf. The puzzle streak moved to the "solve" shelf, so no shelf has more than five books. See `docs/monster-tower-2026-12-24.md`.
- **Titles** use Balsamiq Sans, because its printed Bulgarian letters are easy for young readers.
- **Tests:** `node --test scripts/test-story-bookshelf.cjs`.

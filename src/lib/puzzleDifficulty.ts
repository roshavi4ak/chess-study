export interface PuzzleDifficulty {
    minOffset: number;
    maxOffset: number;
    preferredOffset: number;
    allowStudentChoice: boolean;
}

// Children solve most puzzles well below their rating and about a third of those above it, and they stop
// about twice as often after a miss. The usual puzzle is therefore a comfortable one.
export const DEFAULT_PUZZLE_DIFFICULTY: Readonly<PuzzleDifficulty> = {
    minOffset: -500, maxOffset: 300, preferredOffset: -300, allowStudentChoice: true,
};
export const MIN_DIFFICULTY_OFFSET = -600;
export const MAX_DIFFICULTY_OFFSET = 1000;
// Marks settings saved with the comfortable default. Older rows have no version.
export const DIFFICULTY_VERSION = 2;

// A new child starts low and climbs quickly; Lichess gives every new account 1500, whatever the child knows.
export const STARTING_PUZZLE_RATING = 800;
const SETTLED_PUZZLE_GAMES = 30;

// About one puzzle in five is near the child's own level.
export const STRETCH_CHANCE = 0.2;
export const STRETCH_OFFSET = 300;

export function isPuzzleDifficulty(value: unknown): value is PuzzleDifficulty {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const settings = value as PuzzleDifficulty;
    return [settings.minOffset, settings.maxOffset, settings.preferredOffset].every(Number.isInteger)
        && settings.minOffset >= MIN_DIFFICULTY_OFFSET && settings.maxOffset <= MAX_DIFFICULTY_OFFSET
        && settings.minOffset <= settings.preferredOffset && settings.preferredOffset <= settings.maxOffset
        && typeof settings.allowStudentChoice === "boolean";
}

// Before version 2, choosing any target also stored the automatic limits of that time (0 to +300).
// Nobody picked those limits, so such rows get today's limits; only a clear wish for harder puzzles is kept.
function isOldAutomaticChoice(value: PuzzleDifficulty & { version?: unknown }) {
    return value.version === undefined && value.allowStudentChoice && value.minOffset === 0 && value.maxOffset === 300;
}

export function puzzleDifficulty(value: unknown): PuzzleDifficulty {
    if (!isPuzzleDifficulty(value)) return { ...DEFAULT_PUZZLE_DIFFICULTY };
    if (isOldAutomaticChoice(value)) {
        return { ...DEFAULT_PUZZLE_DIFFICULTY, ...(value.preferredOffset > 100 ? { preferredOffset: value.preferredOffset } : {}) };
    }
    return {
        minOffset: value.minOffset, maxOffset: value.maxOffset,
        preferredOffset: value.preferredOffset, allowStudentChoice: value.allowStudentChoice,
    };
}

export const storedPuzzleDifficulty = (settings: PuzzleDifficulty) => ({
    minOffset: settings.minOffset, maxOffset: settings.maxOffset,
    preferredOffset: settings.preferredOffset, allowStudentChoice: settings.allowStudentChoice, version: DIFFICULTY_VERSION,
});

export function difficultyRange(rating: number | null | undefined, settings: PuzzleDifficulty) {
    const { minOffset, maxOffset, preferredOffset, allowStudentChoice } = settings;
    const studentRating = typeof rating === "number" && Number.isFinite(rating) ? Math.round(rating) : STARTING_PUZZLE_RATING;
    const min = Math.max(0, studentRating + minOffset);
    const max = Math.max(min, studentRating + maxOffset);
    const target = Math.min(max, Math.max(min, studentRating + preferredOffset));
    return { minOffset, maxOffset, preferredOffset, allowStudentChoice, studentRating, min, max, target };
}

export function puzzleRatingRange(rating: number | null | undefined, stored: unknown) {
    return difficultyRange(rating, puzzleDifficulty(stored));
}

// `roll` is a random number from 0 to 1. The harder puzzle stops at the child's own level and at the coach's limits.
export function selectionTarget(range: { studentRating: number; target: number; max: number }, roll: number) {
    if (roll >= STRETCH_CHANCE || range.target >= range.studentRating) return range.target;
    return Math.min(range.max, range.studentRating, range.target + STRETCH_OFFSET);
}

// Lichess marks a rating as provisional until enough puzzles are played. Only a settled rating says something about the child.
export function startingPuzzleRating(perf: { rating?: number; games?: number; prov?: boolean } | undefined) {
    if (!perf || typeof perf.rating !== "number" || !Number.isFinite(perf.rating)) return STARTING_PUZZLE_RATING;
    if (perf.prov || (perf.games ?? 0) < SETTLED_PUZZLE_GAMES) return Math.min(Math.round(perf.rating), STARTING_PUZZLE_RATING);
    return Math.round(perf.rating);
}

export type PuzzleDifficultyView = ReturnType<typeof puzzleRatingRange> & { canEditLimits: boolean };

// Rules for the coach-hosted puzzle contest: everyone gets the same fixed set of puzzles and a time limit.
// A wrong move is recorded and the child may keep trying, but only puzzles solved without any wrong move
// ("clean") score. Ties are broken by the coach's choice: time of the last clean solve, or fewest tries.

export const CONTEST_LIMITS = {
    minRating: 400,
    maxRating: 3000,
    minPuzzles: 3,
    maxPuzzles: 40,
    minMinutes: 1,
    maxMinutes: 90,
    maxTags: 20,
} as const;

export const CONTEST_DEFAULTS = { minRating: 600, maxRating: 1200, count: 12, minutes: 20, tiebreak: "TIME" as ContestTiebreak };
export const MAX_CONTESTANTS = 80;

export type ContestTiebreak = "TIME" | "TRIES";

export interface ContestSettingsInput {
    minRating: number;
    maxRating: number;
    tags: string[];
    count: number;
    minutes: number;
    tiebreak: ContestTiebreak;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(value)));

// Returns clean settings, or throws a message for the coach.
export function normalizeContestSettings(input: ContestSettingsInput): ContestSettingsInput {
    const numbers = [input.minRating, input.maxRating, input.count, input.minutes];
    if (numbers.some(value => typeof value !== "number" || !Number.isFinite(value))) throw new Error("Invalid contest settings");
    let minRating = clamp(input.minRating, CONTEST_LIMITS.minRating, CONTEST_LIMITS.maxRating);
    let maxRating = clamp(input.maxRating, CONTEST_LIMITS.minRating, CONTEST_LIMITS.maxRating);
    if (minRating > maxRating) [minRating, maxRating] = [maxRating, minRating];
    const tags = Array.isArray(input.tags)
        ? [...new Set(input.tags.filter(tag => typeof tag === "string" && /^[A-Za-z0-9]{1,40}$/.test(tag)))].slice(0, CONTEST_LIMITS.maxTags)
        : [];
    return {
        minRating,
        maxRating,
        tags,
        count: clamp(input.count, CONTEST_LIMITS.minPuzzles, CONTEST_LIMITS.maxPuzzles),
        minutes: clamp(input.minutes, CONTEST_LIMITS.minMinutes, CONTEST_LIMITS.maxMinutes),
        tiebreak: input.tiebreak === "TRIES" ? "TRIES" : "TIME",
    };
}

export interface ContestantScore {
    name: string | null;
    clean: number; // puzzles solved without a wrong move
    solved: number; // all solved puzzles
    tries: number;
    lastCleanMs: number | null; // time from the start to the last clean solve
}

const byTime = (a: ContestantScore, b: ContestantScore) => (a.lastCleanMs ?? Infinity) - (b.lastCleanMs ?? Infinity);
const byTries = (a: ContestantScore, b: ContestantScore) => a.tries - b.tries;

// Negative when `a` places ahead of `b`; 0 when the rules cannot separate them.
// Most clean solves first; then the chosen tie-break, then the other one, then more solves overall.
export function compareContestants(a: ContestantScore, b: ContestantScore, tiebreak: ContestTiebreak) {
    if (b.clean !== a.clean) return b.clean - a.clean;
    const [first, second] = tiebreak === "TRIES" ? [byTries, byTime] : [byTime, byTries];
    return (a.clean > 0 ? first(a, b) || second(a, b) : 0) || b.solved - a.solved;
}

export function rankContestants<T extends ContestantScore>(racers: T[], tiebreak: ContestTiebreak): T[] {
    return [...racers].sort((a, b) => compareContestants(a, b, tiebreak) || (a.name ?? "").localeCompare(b.name ?? ""));
}

// Shared places for contestants the rules cannot separate (1, 2, 2, 4 …). `ranked` must already be ranked.
export function contestPlaces(ranked: ContestantScore[], tiebreak: ContestTiebreak): number[] {
    const places: number[] = [];
    ranked.forEach((racer, index) => {
        places.push(index > 0 && compareContestants(ranked[index - 1], racer, tiebreak) === 0 ? places[index - 1] : index + 1);
    });
    return places;
}

export interface ContestPuzzleState {
    mistakes: number;
    solved: boolean;
}

// tries on one puzzle: every wrong move ends a try, and the solve is the last try.
export const puzzleTries = (state: ContestPuzzleState) => state.mistakes + (state.solved ? 1 : 0);
export const isClean = (state: ContestPuzzleState) => state.solved && state.mistakes === 0;

// The next puzzle to show after `index`: the first unsolved one after it, wrapping round; null when all are solved.
export function nextOpenPuzzle(states: ContestPuzzleState[], index: number): number | null {
    for (let step = 1; step <= states.length; step++) {
        const candidate = (index + step) % states.length;
        if (!states[candidate]?.solved) return candidate;
    }
    return null;
}

export function formatDuration(ms: number | null) {
    if (ms === null) return "—";
    const seconds = Math.max(0, Math.round(ms / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

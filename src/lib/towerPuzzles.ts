import { Chess } from "chess.js";
import { LEVEL_POINTS, levelStart, TOWER_LEVELS, type TowerPuzzle } from "@/lib/tower";

// Puzzle types for the tower, with the Lichess theme names. A position with a mate is shown as a mate (or as one of
// the ideas that lead to it), so the goal the child reads is always true.
const FIRST_MATES = ["mateIn1", "mateIn2", "backRankMate", "smotheredMate"];
const MATES = [...FIRST_MATES, "mateIn3", "mateIn4", "arabianMate", "anastasiaMate", "bodenMate", "doubleBishopMate", "dovetailMate", "hookMate", "killBoxMate", "vukovicMate"];
const EASY = ["hangingPiece", "fork", "pin", "skewer", "discoveredAttack", "trappedPiece", "promotion", "advancedPawn", "capturingDefender", "enPassant", "attackingF2F7", "doubleCheck", "pawnEndgame", "rookEndgame", "queenEndgame"];
const HARD = ["deflection", "attraction", "sacrifice", "exposedKing", "kingsideAttack", "queensideAttack", "defensiveMove", "quietMove", "intermezzo", "clearance", "interference", "xRayAttack", "zugzwang", "bishopEndgame", "knightEndgame", "queenRookEndgame"];
const WITH_MATE = ["doubleCheck", "deflection", "attraction", "sacrifice", "discoveredAttack"];
export const TOWER_KINDS = [...MATES, ...EASY, ...HARD];
// Up to this rating only the types a beginner knows.
const EASY_UNTIL = 700;

// How much harder each next puzzle is. A level's 300 points last for its whole climb: 20 puzzles for one tower,
// 40 for three. After that the rating still rises, but slowly.
export const towerStep = (level: number, rating: number) =>
    rating < levelStart(level) + LEVEL_POINTS ? LEVEL_POINTS / (10 + 10 * TOWER_LEVELS[level].towers.length) : 4;

const childMoves = (rating: number) => rating < 430 ? 1 : 2 + Math.floor(Math.max(0, rating - 400) / 600);

export interface PuzzleCandidate { id: string; fen: string; solution: string; rating: number; tags: string[] }

const endsInMate = (tags: string[]) => tags.some(tag => tag === "mate" || tag.startsWith("mateIn") || MATES.includes(tag));

export function kindsOf(tags: string[], rating: number): string[] {
    const allowed = endsInMate(tags) ? [...MATES, ...WITH_MATE] : [...EASY, ...HARD];
    const known = rating < EASY_UNTIL ? [...EASY, ...FIRST_MATES] : allowed;
    return [...new Set(tags)].filter(tag => allowed.includes(tag) && known.includes(tag));
}

// The whole solution must work on the tower's board: legal moves, the child moves last, pawns become queens.
function playable(candidate: PuzzleCandidate): { moves: string[]; mate: boolean } | null {
    const moves = candidate.solution.trim().split(/\s+/);
    if (moves.length % 2 || moves.length / 2 > childMoves(candidate.rating)) return null;
    if (moves.some((move, index) => index % 2 === 1 && move.length === 5 && move[4] !== "q")) return null;
    try {
        const game = new Chess(candidate.fen);
        for (const move of moves) game.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] });
        return { moves, mate: game.isCheckmate() };
    } catch {
        return null;
    }
}

// A row of puzzles where every rating is higher than the one before, with as many different types as the pool allows.
export function pickTowerPuzzles(pool: PuzzleCandidate[], level: number, after: number, count: number): TowerPuzzle[] {
    const sorted = pool.filter(puzzle => puzzle.rating > after).sort((a, b) => a.rating - b.rating);
    const uses = new Map<string, number>(), picked: TowerPuzzle[] = [];
    let last = after;
    while (picked.length < count) {
        const step = towerStep(level, last), higher = sorted.filter(puzzle => puzzle.rating > last);
        // The next step holds the choice; with no puzzle in it, take the nearest higher one.
        const near = higher.filter(puzzle => puzzle.rating <= last + step * 1.5), group = near.length ? near : higher.slice(0, 1);
        if (!group.length) break;
        const previous = picked[picked.length - 1];
        // The least used type comes first. A mate should not follow a mate.
        const options = group.flatMap(puzzle => kindsOf(puzzle.tags, puzzle.rating).map(kind => ({
            puzzle, kind, cost: (uses.get(kind) ?? 0) + (kind === previous?.kind ? 5 : 0) + (previous?.mate && endsInMate(puzzle.tags) ? 3 : 0),
            off: Math.abs(puzzle.rating - last - step),
        }))).sort((a, b) => a.cost - b.cost || a.off - b.off);
        let next: TowerPuzzle | null = null;
        for (const { puzzle, kind } of options) {
            const line = playable(puzzle);
            if (!line || line.mate !== endsInMate(puzzle.tags)) continue;
            next = { id: puzzle.id, fen: puzzle.fen, moves: line.moves, rating: puzzle.rating, kind, mate: line.mate };
            break;
        }
        // When nothing in this step fits, go on above it.
        last = next?.rating ?? group[group.length - 1].rating;
        if (!next) continue;
        picked.push(next);
        uses.set(next.kind, (uses.get(next.kind) ?? 0) + 1);
    }
    return picked;
}

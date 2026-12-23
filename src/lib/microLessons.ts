import { Chess } from "chess.js";
import { learningMove } from "./puzzleLearning";

export const MICRO_LESSONS = {
    safeCapture: { fen: "7k/8/8/n7/8/8/8/R6K w - - 0 1", move: "a1a5", targets: ["a5"], challenge: "7k/8/1b6/8/8/8/8/1R5K w - - 0 1", answer: "b1b6" },
    checkmate: { fen: "7k/5Q2/6K1/8/8/8/8/8 w - - 0 1", move: "f7g7", targets: ["h8"], challenge: "7k/4Q3/6K1/8/8/8/8/8 w - - 0 1", answer: "e7g7" },
    fork: { fen: "3q3k/8/8/4N3/8/8/8/7K w - - 0 1", move: "e5f7", targets: ["h8", "d8"], challenge: "2q3k1/8/2N5/8/8/8/8/7K w - - 0 1", answer: "c6e7" },
    pin: { fen: "4k3/3n4/8/8/2B5/8/8/7K w - - 0 1", move: "c4b5", targets: ["d7", "e8"], challenge: "4k3/3n4/8/8/8/8/8/5B1K w - - 0 1", answer: "f1b5" },
    defend: { fen: "r6k/8/8/8/8/8/8/R6K w - - 0 1", move: "a1b1", targets: ["a8"], challenge: "2r4k/8/8/8/8/8/8/2R4K w - - 0 1", answer: "c1d1" },
    discoveredAttack: { fen: "1q4k1/8/8/1B6/8/8/8/1R4K1 w - - 0 1", move: "b5c4", targets: ["b8", "g8"], challenge: "3q4/8/7k/8/3N4/8/8/3R2K1 w - - 0 1", answer: "d4f5" },
} as const;
export type MicroLessonId = keyof typeof MICRO_LESSONS;

export function lessonForLevel(levelId: string): MicroLessonId | null {
    return ({ "pawn-1": "safeCapture", "pawn-2": "checkmate", "pawn-3": "defend", "knight-1": "fork", "knight-2": "checkmate", "knight-3": "fork", "bishop-1": "pin", "rook-2": "discoveredAttack" } as Record<string, MicroLessonId>)[levelId] ?? null;
}

export function lessonAnswer(id: MicroLessonId, uci: string) {
    const lesson = MICRO_LESSONS[id];
    try {
        const game = new Chess(lesson.challenge);
        const side = game.turn();
        const played = learningMove(game, uci);
        if (id === "checkmate") return game.isCheckmate();
        if (id === "defend") return played.from === lesson.answer.slice(0, 2) && !game.isAttacked(played.to, side === "w" ? "b" : "w");
        return uci === lesson.answer;
    } catch { return false; }
}

export interface LessonIdea {
    lines: { from: string; to: string; kind: "attack" | "guard" | "chain" }[];
    door?: { square: string; open: boolean };
}

// What is drawn on the board. In the example each line appears once the child has found its target, so it never gives the
// answer away; after the challenge the whole idea is drawn in the child's own position.
export function lessonIdea(id: MicroLessonId, phase: "intro" | "example" | "challenge" | "solved", found: readonly string[] = [], fen?: string): LessonIdea {
    const idea = (lines: LessonIdea["lines"], door?: LessonIdea["door"]): LessonIdea => ({ lines: phase === "example" ? lines.filter(line => found.includes(line.to)) : lines, door });
    if (id === "discoveredAttack") {
        if (phase === "intro") return idea([], { square: "b5", open: false });
        if (phase === "challenge") return idea([], { square: "d4", open: false });
        return phase === "example"
            ? idea([{ from: "b1", to: "b8", kind: "attack" }, { from: "c4", to: "g8", kind: "attack" }], { square: "b5", open: true })
            : idea([{ from: "d1", to: "d8", kind: "attack" }, { from: "f5", to: "h6", kind: "attack" }], { square: "d4", open: true });
    }
    if (phase === "intro" || phase === "challenge") return idea([]);
    if (id === "fork") return idea((phase === "example" ? ["h8", "d8"] : ["g8", "c8"]).map(to => ({ from: phase === "example" ? "f7" : "e7", to, kind: "attack" })));
    if (id === "pin") return idea([{ from: "b5", to: "d7", kind: "chain" }, { from: "d7", to: "e8", kind: "chain" }]);
    if (id === "defend" && phase === "example") return { lines: found.includes("a8") ? [{ from: "a8", to: "a1", kind: "attack" }] : [] };
    if (id === "checkmate") {
        const game = new Chess(fen ?? (() => { const example = new Chess(MICRO_LESSONS.checkmate.fen); learningMove(example, MICRO_LESSONS.checkmate.move); return example.fen(); })());
        const [king] = game.findPiece({ type: "k", color: "b" }), [ownKing] = game.findPiece({ type: "k", color: "w" }), [queen] = game.findPiece({ type: "q", color: "w" });
        if (!king || !queen || !ownKing || (phase === "example" && !found.includes(king))) return { lines: [] };
        // The guard line is shown only when the king really protects the queen.
        return { lines: [{ from: queen, to: king, kind: "attack" }, ...(game.attackers(queen, "w").includes(ownKing) ? [{ from: ownKing as string, to: queen as string, kind: "guard" as const }] : [])] };
    }
    return idea([]);
}

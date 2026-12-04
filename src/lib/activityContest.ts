import { Chess } from "chess.js";
import { checkWrittenAnswer } from "./notationTrainer";
import { legalTargets, playMove, startState, type BoardLevel } from "./miniGames";
import { isSolved, isStuck, MAX_CAPTURES, parsePieces, playSoloMove, soloMoves } from "./soloChess";
import type { QuizQuestion, QuizQuestionView } from "./visualQuiz";
import { isQuizSection, MAX_QUIZ_SECTIONS, type QuizSection, type VisualQuizLevel } from "./visualQuizLevels";
import { CONTEST_LIMITS } from "./puzzleContest";

export const ACTIVITY_KINDS = ["puzzle", "opening", "endgame", "notation", "mini", "coordinates", "solo", "quiz"] as const;
export type ActivityKind = typeof ACTIVITY_KINDS[number];
export type OpeningLineSelection =
    | { mode: "range"; from: number | null; to: number | null }
    | { mode: "specific"; ids: string[] };
export type OpeningLineOption = { id: string; number: number | null; moves: string };
export type ContestSection = { kind: ActivityKind; topic: string; count: number; tags?: string[]; direction?: "write" | "play"; openingLines?: OpeningLineSelection; quizLevel?: VisualQuizLevel };
export const MAX_ACTIVITY_SECTIONS = MAX_QUIZ_SECTIONS + 10;

export function contestQuizSection(section: ContestSection): QuizSection | undefined {
    const config = { level: section.quizLevel, topic: section.topic, count: section.count };
    return section.kind === "quiz" && isQuizSection(config) ? config : undefined;
}

export function validContestSectionCounts(sections: readonly ContestSection[]) {
    if (!sections.length || sections.length > MAX_ACTIVITY_SECTIONS) return false;
    const quiz = sections.filter(section => section.kind === "quiz");
    const other = sections.filter(section => section.kind !== "quiz");
    const otherCount = other.reduce((total, section) => total + section.count, 0);
    return quiz.length <= MAX_QUIZ_SECTIONS && quiz.every(contestQuizSection) && other.length <= 10 &&
        other.every(section => Number.isSafeInteger(section.count) && section.count > 0) &&
        otherCount <= CONTEST_LIMITS.maxPuzzles && (quiz.length > 0 || otherCount >= CONTEST_LIMITS.minPuzzles);
}
type Orientation = "white" | "black";
export type ActivityTask =
    | { kind: "puzzle" | "opening" | "endgame"; id: string; fen: string; moves: string[]; name?: string; rating?: number }
    | { kind: "notation"; id: string; fen: string; san: string; highlight: string[]; move?: string }
    | { kind: "mini"; id: string; level: BoardLevel }
    | { kind: "coordinates"; id: string; square: string; orientation: Orientation }
    | { kind: "solo"; id: string; pieces: string[] }
    | { kind: "quiz"; id: string; level: VisualQuizLevel; question: QuizQuestion };

export function validOpeningSelection(selection?: OpeningLineSelection): boolean {
    if (selection === undefined) return true;
    if (selection?.mode === "range") {
        return selection.from !== null && selection.to !== null &&
            Number.isSafeInteger(selection.from) && Number.isSafeInteger(selection.to) && selection.from <= selection.to;
    }
    return selection?.mode === "specific" && Array.isArray(selection.ids) && selection.ids.length > 0 &&
        selection.ids.length <= 2000 && selection.ids.every(id => typeof id === "string" && id.length > 0 && id.length <= 100);
}

export function matchesOpeningSelection(line: Pick<OpeningLineOption, "id" | "number">, selection?: OpeningLineSelection): boolean {
    if (!selection) return true;
    if (selection.mode === "specific") return selection.ids.includes(line.id);
    return line.number !== null && selection.from !== null && selection.to !== null &&
        line.number >= selection.from && line.number <= selection.to;
}

export function contestTaskKey(task: ActivityTask): string {
    if (task.kind === "opening") {
        const position = task.fen.split(" ").slice(0, 4).join(" ");
        return "opening:" + position + ":" + task.moves.join(" ");
    }
    return task.kind + ":" + task.id;
}

export function activityTasks(settings: unknown): ActivityTask[] | undefined {
    if (!settings || typeof settings !== "object" || !("activityTasks" in settings)) return;
    return settings.activityTasks as ActivityTask[];
}

export function contestKind(tasks?: ActivityTask[]) {
    if (!tasks?.length) return "puzzle";
    return tasks.every(task => task.kind === tasks[0].kind) ? tasks[0].kind : "mixed";
}

export type TaskPosition =
    | { kind: "chess"; fen: string; orientation: Orientation; san?: string }
    | { kind: "notation"; fen: string; highlight: string[] }
    | { kind: "coordinates"; square: string; orientation: Orientation }
    | { kind: "solo"; pieces: Record<string, { pieceType: string }>; remaining: Record<string, number>; moves: { from: string; to: string }[] }
    | { kind: "mini"; pieces: Record<string, { pieceType: string }>; at: string; targets: string[]; apples: string[]; star?: string; goal: BoardLevel["goal"] }
    | { kind: "quiz"; question: QuizQuestionView; tried: string[] };

function chessPosition(fen: string, moves: string[]) {
    const board = new Chess(fen);
    for (const move of moves) applyUci(board, move);
    return board;
}

export function applyUci(board: Chess, move: string) {
    return board.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] });
}

function miniPosition(level: BoardLevel, path: string[]) {
    let state = startState(level);
    for (const move of path) {
        const result = playMove(level, state, move.slice(2), move.slice(0, 2));
        if (result) state = result.state;
    }
    return state;
}

function soloPosition(pieces: string[], path: string[]) {
    let state = parsePieces(pieces);
    for (const move of path) {
        state = playSoloMove(state, { from: move.slice(0, 2), to: move.slice(2) }) ?? state;
    }
    return state;
}

export function taskPosition(task: ActivityTask, path: string[]): TaskPosition {
    if (task.kind === "quiz") {
        const { fen, topic, prompt, choices, moves } = task.question;
        return { kind: "quiz", question: { fen, topic, prompt, choices, moves }, tried: path };
    }
    if (task.kind === "coordinates") return { kind: "coordinates", square: task.square, orientation: task.orientation };
    if (task.kind === "notation") return task.move
        ? { kind: "chess", fen: task.fen, orientation: new Chess(task.fen).turn() === "w" ? "white" : "black", san: task.san }
        : { kind: "notation", fen: task.fen, highlight: task.highlight };
    if (task.kind === "solo") {
        const state = soloPosition(task.pieces, path);
        return {
            kind: "solo",
            pieces: Object.fromEntries(state.map(piece => [piece.square, { pieceType: `w${piece.piece}` }])),
            remaining: Object.fromEntries(state.map(piece => [piece.square, MAX_CAPTURES - piece.captures])),
            moves: soloMoves(state),
        };
    }
    if (task.kind === "mini") {
        const { level } = task;
        const state = miniPosition(level, path);
        const pieces: Record<string, { pieceType: string }> = { [state.at]: { pieceType: `w${level.piece}` } };
        for (const square of level.friendlyPawns ?? []) pieces[square] = { pieceType: "wP" };
        for (const piece of [...(level.targets ?? []), ...(level.guards ?? [])]) {
            if (!state.captured.includes(piece.square)) pieces[piece.square] = { pieceType: `b${piece.piece}` };
        }
        return {
            kind: "mini", pieces, at: state.at, targets: legalTargets(level, state),
            apples: (level.apples ?? []).filter(square => !state.collected.includes(square)),
            star: level.star, goal: level.goal,
        };
    }
    return { kind: "chess", fen: chessPosition(task.fen, path).fen(), orientation: new Chess(task.fen).turn() === "w" ? "white" : "black" };
}

export type AnswerOutcome =
    | { result: "progress" | "solved"; path: string[] }
    | { result: "wrong"; path: string[]; review?: { fen: string; played: string; expected: string; ply: number } };

export function gradeTask(task: ActivityTask, path: string[], answer: string): AnswerOutcome | null {
    if (task.kind === "quiz") {
        if (!/^[0-3]$/.test(answer) || path.includes(answer)) return null;
        return { result: Number(answer) === task.question.correct ? "solved" : "wrong", path: [...path, answer] };
    }
    if (task.kind === "coordinates") {
        if (!/^[a-h][1-8]$/.test(answer)) return null;
        return { result: answer === task.square ? "solved" : "wrong", path };
    }
    if (task.kind === "notation") {
        if (task.move) {
            try {
                if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(answer)) return null;
                applyUci(new Chess(task.fen), answer);
            } catch {
                return null;
            }
            return answer === task.move ? { result: "solved", path } : {
                result: "wrong", path, review: { fen: task.fen, played: answer, expected: task.move, ply: 0 },
            };
        }
        return { result: checkWrittenAnswer(answer, task.san) === "exact" ? "solved" : "wrong", path };
    }
    if (task.kind === "solo") {
        if (answer === "reset") return path.length ? { result: "wrong", path: [] } : null;
        if (!/^[a-h][1-8][a-h][1-8]$/.test(answer)) return null;
        const next = playSoloMove(soloPosition(task.pieces, path), { from: answer.slice(0, 2), to: answer.slice(2) });
        if (!next) return null;
        if (isStuck(next)) return { result: "wrong", path: [] };
        return { result: isSolved(next) ? "solved" : "progress", path: [...path, answer] };
    }
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(answer)) return null;
    if (task.kind === "mini") {
        const move = playMove(task.level, miniPosition(task.level, path), answer.slice(2), answer.slice(0, 2));
        if (!move) return null;
        if (move.result === "won") return { result: "solved", path: [...path, answer] };
        if (move.result === "caught" || path.length >= 99) return { result: "wrong", path: [] };
        return { result: "progress", path: [...path, answer] };
    }
    const board = chessPosition(task.fen, path);
    const fen = board.fen();
    const expected = task.moves[path.length];
    if (!expected) return null;
    try {
        applyUci(board, answer);
    } catch {
        return null;
    }
    if (answer !== expected) {
        const promotion = task.kind === "endgame" && task.id.endsWith(":promote");
        const alternative = promotion
            ? answer.length === 5 && answer.slice(0, 4) === expected.slice(0, 4)
            : path.length === task.moves.length - 1 && board.isCheckmate()
                && (task.kind !== "opening" || chessPosition(fen, [expected]).isCheckmate());
        if (!alternative) return { result: "wrong", path, review: { fen, played: answer, expected, ply: path.length } };
    }
    const next = [...path, answer];
    const reply = task.moves[next.length];
    if (reply) next.push(reply);
    return { result: next.length === task.moves.length ? "solved" : "progress", path: next };
}


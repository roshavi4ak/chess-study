import { Chess, type Square } from "chess.js";
import { PIECE_VALUES, moveWarning } from "./chessTeaching";
import { learningMove } from "./puzzleLearning";

// What the board shows after a wrong move. Every claim is checked on the board: a piece "is lost" only when the
// capture wins material, and nothing here ever mentions the right move.
export interface StoryReply { from: Square; to: Square; fen: string }
export interface FallenPiece { square: Square; piece: string } // piece as the board names it, e.g. "wQ"
export type MistakeStory =
    // quiet: nothing is lost right away. better: no safe claim beyond "there is a stronger move". draw: the move ends the game.
    | { kind: "quiet" | "better" | "draw" }
    | { kind: "danger"; reply: StoryReply }
    | { kind: "mate"; reply: StoryReply; fallen: FallenPiece }
    // gained: what the child captured first. partial: the child can take something back, but less.
    | { kind: "lost"; reply: StoryReply; fallen: FallenPiece; lost: string; gained: string | null; partial: boolean };
export type EngineReply = { move: string; matesSoon: boolean };

const pieceName = (color: string, type: string) => color + type.toUpperCase();

function playReply(fen: string, uci: string, reply: string) {
    const game = new Chess(fen);
    const played = learningMove(game, uci);
    const answer = learningMove(game, reply);
    return { game, played, answer, reply: { from: answer.from, to: answer.to, fen: game.fen() } satisfies StoryReply };
}

function lostStory(fen: string, uci: string, replyUci: string): MistakeStory | null {
    const { game, played, answer, reply } = playReply(fen, uci, replyUci);
    if (!answer.captured) return null;
    const canTakeBack = game.moves({ verbose: true }).some(move => move.to === answer.to && move.captured);
    const lost = PIECE_VALUES[answer.captured] + (answer.promotion && !canTakeBack ? PIECE_VALUES[answer.promotion] - PIECE_VALUES.p : 0);
    const back = canTakeBack ? PIECE_VALUES[answer.piece] : 0;
    const gained = (played.captured ? PIECE_VALUES[played.captured] : 0) + (played.promotion ? PIECE_VALUES[played.promotion] - PIECE_VALUES.p : 0);
    if (lost - back <= gained) return null;
    const square = answer.isEnPassant() ? `${answer.to[0]}${answer.from[1]}` as Square : answer.to;
    return { kind: "lost", reply, fallen: { square, piece: pieceName(played.color, answer.captured) },
        lost: answer.captured, gained: played.captured ?? null, partial: canTakeBack };
}

const matesNext = (fen: string) => new Chess(fen).moves().some(move => move.endsWith("#"));

export function mistakeStory(fen: string, uci: string, engine: EngineReply | null): MistakeStory {
    const game = new Chess(fen);
    learningMove(game, uci);
    if (game.isGameOver()) return { kind: game.isCheckmate() ? "better" : "draw" };
    const warning = moveWarning(fen, uci);
    if (warning?.kind === "mate") {
        const { game: mated, reply } = playReply(fen, uci, warning.reply);
        const color = mated.turn();
        return { kind: "mate", reply, fallen: { square: mated.findPiece({ type: "k", color })[0], piece: pieceName(color, "k") } };
    }
    if (engine) {
        const lost = lostStory(fen, uci, engine.move);
        if (lost) return lost;
        if (engine.matesSoon) return { kind: "danger", reply: playReply(fen, uci, engine.move).reply };
        return { kind: warning ? "better" : "quiet" };
    }
    if (!warning) return { kind: "quiet" };
    // Without the computer, trust a simple capture only when it does not run into checkmate.
    const lost = lostStory(fen, uci, warning.reply);
    return lost && lost.kind === "lost" && !matesNext(lost.reply.fen) ? lost : { kind: "better" };
}

// The same position without one piece, for a piece that is drawn separately while it falls.
export function hidePiece(fen: string, square: string) {
    const [placement, ...rest] = fen.split(" ");
    const rows = placement.split("/").map(row => row.replace(/\d/g, digit => "1".repeat(Number(digit))));
    const row = 8 - Number(square[1]), column = square.charCodeAt(0) - 97;
    rows[row] = `${rows[row].slice(0, column)}1${rows[row].slice(column + 1)}`;
    return [rows.map(item => item.replace(/1+/g, ones => String(ones.length))).join("/"), ...rest].join(" ");
}

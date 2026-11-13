import { Chess, validateFen } from "chess.js";

export type ViewerMove = {
    san: string;
    from: string;
    to: string;
    color: "w" | "b";
    moveNumber: number;
    fen: string;
    comment?: string;
};

export type ViewerGame = {
    startFen: string;
    moves: ViewerMove[];
    headers: Record<string, string>;
    startComment?: string;
};

export type ParseResult = { ok: true; game: ViewerGame } | { ok: false; reason: "empty" | "invalid" };

const FEN_DEFAULTS = ["w", "-", "-", "0", "1"];

/** Completes a FEN that only has its first fields (e.g. the board part copied from a diagram). */
export function normalizeFen(input: string): string | null {
    const fields = input.trim().split(/\s+/);
    if (fields.length === 0 || fields.length > 6 || fields[0].split("/").length !== 8) return null;
    const fen = [...fields, ...FEN_DEFAULTS.slice(fields.length - 1)].join(" ");
    return validateFen(fen).ok ? fen : null;
}

/** Removes clock/eval commands such as [%clk 0:03:00] that Lichess and chess.com put in comments. */
function cleanComment(comment: string): string | undefined {
    const text = comment.replace(/\[%[^\]]*\]/g, "").replace(/\s+/g, " ").trim();
    return text || undefined;
}

/** A PGN file can hold many games; the viewer shows the first one. */
function firstGame(pgn: string): string {
    return pgn.split(/\r?\n\s*\r?\n(?=\s*\[Event\s)/)[0];
}

export function parseGameInput(input: string): ParseResult {
    const text = input.replace(/^﻿/, "").trim();
    if (!text) return { ok: false, reason: "empty" };

    if (!text.includes("\n") && !text.startsWith("[")) {
        const fen = normalizeFen(text);
        if (fen) return { ok: true, game: { startFen: fen, moves: [], headers: {} } };
    }

    const chess = new Chess();
    try {
        chess.loadPgn(firstGame(text), { strict: false });
    } catch {
        return { ok: false, reason: "invalid" };
    }

    const history = chess.history({ verbose: true });
    // chess.js fills missing roster tags with placeholders such as "?" and "????.??.??".
    const headers = Object.fromEntries(Object.entries(chess.getHeaders()).filter(([, value]) => value && !/^[?.\s]*$/.test(value)));
    if (history.length === 0 && !headers.FEN) return { ok: false, reason: "invalid" };

    const comments = new Map(chess.getComments().map(({ fen, comment }) => [fen, cleanComment(comment)]));
    const startFen = history[0]?.before ?? chess.fen();
    const moves = history.map(move => ({
        san: move.san,
        from: move.from,
        to: move.to,
        color: move.color,
        moveNumber: Number(move.before.split(" ")[5]) || 1,
        fen: move.after,
        comment: comments.get(move.after),
    }));
    return { ok: true, game: { startFen, moves, headers, startComment: comments.get(startFen) } };
}

/** The position after `ply` half-moves (0 = the starting position). */
export function fenAtPly(game: ViewerGame, ply: number): string {
    return ply <= 0 ? game.startFen : game.moves[Math.min(ply, game.moves.length) - 1].fen;
}

import { Chess, DEFAULT_POSITION, type Square } from "chess.js";
import { BOTS } from "./bots";

const LICHESS_END_STATUSES = new Set([
    "aborted", "mate", "resign", "stalemate", "timeout", "draw", "outoftime",
    "cheat", "noStart", "unknownFinish", "insufficientMaterialClaim", "variantEnd",
]);
const LICHESS_DRAW_STATUSES = new Set(["draw", "stalemate", "outoftime", "timeout", "insufficientMaterialClaim"]);

export function lichessEndReason(status: string | undefined): string | undefined {
    return status && LICHESS_END_STATUSES.has(status) ? status : undefined;
}

export type GameResult = "win" | "loss" | "draw";
type GameSnapshot = {
    gameId: string;
    color: "white" | "black";
    moves: string[];
    revision: number;
};
export type AnimalGameSnapshot = GameSnapshot & {
    source: "animal";
    botId: string;
    result: GameResult | null;
};
export type LichessGameSnapshot = GameSnapshot & {
    source: "lichess-ai";
    level: number;
    initialFen?: string;
    endReason?: string;
    winner?: "white" | "black" | "draw";
};
export type RecordedGameSnapshot = AnimalGameSnapshot | LichessGameSnapshot;

export function lichessGameResult({ color, endReason, winner }: Pick<LichessGameSnapshot, "color" | "endReason" | "winner">): GameResult | null {
    if (!endReason) return null;
    if (winner === "white" || winner === "black") return winner === color ? "win" : "loss";
    return winner === "draw" || LICHESS_DRAW_STATUSES.has(endReason) ? "draw" : null;
}

export function replayGameMoves(moves: string[], startFen = DEFAULT_POSITION): Chess {
    const chess = new Chess(startFen);
    for (const move of moves) {
        if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)) throw new Error("Invalid UCI move");
        const from = move.slice(0, 2) as Square;
        let to = move.slice(2, 4);
        // The Board API can encode castling as a move from the king to its rook.
        if (/^e[18]$/.test(from) && to[1] === from[1] && chess.get(from)?.type === "k") {
            if (to[0] === "a") to = "c" + to[1];
            if (to[0] === "h") to = "g" + to[1];
        }
        chess.move({ from, to, promotion: move[4] });
    }
    return chess;
}

export function validateGameSnapshot(value: unknown) {
    if (!value || typeof value !== "object") throw new Error("Invalid game");
    const input = value as RecordedGameSnapshot;
    if (typeof input.gameId !== "string" || (input.color !== "white" && input.color !== "black") ||
        !Number.isSafeInteger(input.revision) || input.revision < 0 ||
        !Array.isArray(input.moves) || input.moves.length > 18_000 ||
        !input.moves.every(move => typeof move === "string" && move.length <= 5)) throw new Error("Invalid game");

    const playerColor = input.color === "white" ? "WHITE" : "BLACK";
    if (input.source === "animal") {
        if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/.test(input.gameId) ||
            !BOTS.some(bot => bot.id === input.botId)) throw new Error("Invalid animal game");

        const chess = replayGameMoves(input.moves);
        const boardResult = chess.isCheckmate() ? (chess.turn() === input.color[0] ? "loss" : "win")
            : chess.isDraw() ? "draw" : null;
        if (input.result !== boardResult && !(boardResult === null && input.result === "loss")) throw new Error("Invalid game outcome");
        const status = boardResult === "draw" ? "draw" : boardResult ? "mate" : input.result === "loss" ? "resign" : "playing";
        return {
            source: input.source, playerColor, status, result: input.result, moves: input.moves,
            revision: BigInt(input.revision), startFen: DEFAULT_POSITION, opponentId: input.botId, lichessGameId: null,
        } as const;
    }

    if (input.source !== "lichess-ai" || !/^[a-zA-Z0-9]{8}$/.test(input.gameId) ||
        !Number.isInteger(input.level) || input.level < 1 || input.level > 8 ||
        (input.initialFen !== undefined && (typeof input.initialFen !== "string" || input.initialFen.length > 100)) ||
        (input.endReason !== undefined && !LICHESS_END_STATUSES.has(input.endReason)) ||
        (input.winner !== undefined && !["white", "black", "draw"].includes(input.winner))) throw new Error("Invalid Lichess AI game");

    const startFen = input.initialFen && input.initialFen !== "startpos" ? input.initialFen : DEFAULT_POSITION;
    replayGameMoves(input.moves, startFen);
    const status = input.endReason ?? "playing";
    return {
        source: input.source, playerColor, status, result: lichessGameResult(input), moves: input.moves,
        revision: BigInt(input.revision), startFen, opponentId: String(input.level), lichessGameId: input.gameId,
    } as const;
}

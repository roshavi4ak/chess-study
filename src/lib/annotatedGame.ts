import { Chess } from "chess.js";
import { fenAtPly, parseGameInput, type ViewerGame } from "./gameViewer";

export type StudyRating = "recommended" | "other" | "illegal";

export type StudyStep = {
    key: string;
    label: string;
    fen: string;
    from: string;
    to: string;
    rating: StudyRating;
};

type StudyNotePart = string | { text: string; move: StudyStep };

export type StudyPosition = {
    moveRating?: StudyRating;
    lines: StudyStep[][];
    note: StudyNotePart[];
};

type StudyLanguage = "en" | "bg";

export type AnnotatedGameSource = {
    pgn: string;
    positions: {
        // Inline references use [[visible text|line.step]] or [[visible text|mPly]].
        // Line, step, and main-game ply numbers start at 1.
        en: string[];
        bg: string[];
        recommended?: boolean;
        // A line starts at the given main-game ply. "!" marks a recommended
        // move, "--" skips an intervening turn to illustrate a threat, and
        // "~" marks the coordinates of an illegal attempt the book discusses.
        lines?: { from: number; moves: string }[];
    }[];
};

function playStudyLine(fen: string, moves: string, lineNumber: number): StudyStep[] {
    const chess = new Chess(fen);
    const steps: StudyStep[] = [];

    for (const token of moves.split(" ")) {
        if (token === "--") {
            chess.move(token);
            continue;
        }

        const key = `${lineNumber}.${steps.length + 1}`;
        const before = chess.fen();
        const number = chess.moveNumber();
        const prefix = chess.turn() === "w" ? `${number}.` : `${number}...`;
        if (token.startsWith("~")) {
            const from = token.slice(1, 3);
            const to = token.slice(3);
            const label = `${prefix}${from[0] === to[0] ? to : `${from[0]}x${to}`}`;
            steps.push({ key, label, fen: before, from, to, rating: "illegal" });
            continue;
        }

        const recommended = token.startsWith("!");
        const { san, from, to } = chess.move(recommended ? token.slice(1) : token);
        steps.push({ key, label: prefix + san, fen: before, from, to, rating: recommended ? "recommended" : "other" });
    }
    return steps;
}

function parseStudyNote(text: string, lines: StudyStep[][], mainMoves: StudyStep[]): StudyNotePart[] {
    const parts: StudyNotePart[] = [];
    let offset = 0;
    for (const match of text.matchAll(/\[\[([^|\n]+)\|(m\d+|\d+\.\d+)\]\]/g)) {
        const [reference, label, key] = match;
        const [line, step] = key.split(".").map(Number);
        const move = key.startsWith("m") ? mainMoves[Number(key.slice(1)) - 1] : lines[line - 1]?.[step - 1];
        if (!move) throw new Error(`Unknown commentary move ${key} for "${label}".`);
        if (match.index > offset) parts.push(text.slice(offset, match.index));
        parts.push({ text: label, move });
        offset = match.index + reference.length;
    }
    if (offset < text.length) parts.push(text.slice(offset));
    return parts;
}

export function buildAnnotatedGame(source: AnnotatedGameSource, language: StudyLanguage): {
    game: ViewerGame;
    study: StudyPosition[];
} {
    const parsed = parseGameInput(source.pgn);
    if (!parsed.ok || source.positions.length !== parsed.game.moves.length + 1) {
        throw new Error("The commentary must match the game's positions.");
    }

    const game = parsed.game;
    const mainMoves = game.moves.map(({ moveNumber, color, san, from, to }, index): StudyStep => ({
        key: `m${index + 1}`,
        label: `${moveNumber}${color === "w" ? "." : "..."}${san}`,
        fen: fenAtPly(game, index),
        from,
        to,
        rating: source.positions[index + 1].recommended ? "recommended" : "other",
    }));
    const study = source.positions.map((position, ply): StudyPosition => {
        const lines = (position.lines ?? []).map(({ from, moves }, index) => playStudyLine(fenAtPly(game, from), moves, index + 1));
        return {
            moveRating: mainMoves[ply - 1]?.rating,
            lines,
            note: parseStudyNote(position[language].join("\n\n"), lines, mainMoves),
        };
    });
    const comments = study.map(({ note }) => note.map(part => typeof part === "string" ? part : part.text).join(""));
    game.startComment = comments[0];
    game.moves.forEach((move, index) => {
        move.comment = comments[index + 1];
    });
    return { game, study };
}

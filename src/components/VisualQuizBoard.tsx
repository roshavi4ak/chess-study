"use client";

import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";
import { useId } from "react";
import { useTranslations } from "next-intl";
import type { QuizQuestionView } from "@/lib/visualQuiz";

export default function VisualQuizBoard({ question }: { question: Pick<QuizQuestionView, "fen" | "moves"> }) {
    const t = useTranslations("VisualQuiz");
    const id = useId();
    const game = new Chess(question.fen);
    const pieces = game.board().flat().flatMap(piece => piece ? [t("pieceAt", {
        piece: t(`piece_${piece.color}${piece.type}`), square: piece.square,
    })] : []);
    return <figure className="mx-auto w-full max-w-[440px] space-y-2">
        <div aria-hidden="true"><Chessboard options={{ id, position: question.fen, allowDragging: false, allowDrawingArrows: false, animationDurationInMs: 0 }} /></div>
        <figcaption className="space-y-1 text-sm text-slate-600 dark:text-slate-300">
            <p>{t(game.turn() === "w" ? "whiteToMove" : "blackToMove")}</p>
            <p className="sr-only">{pieces.join(". ")}</p>
            {question.moves && <p className="font-mono">{question.moves}</p>}
        </figcaption>
    </figure>;
}

"use client";

import { useEffect, useRef, useState } from "react";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";
import { useLegalMoves } from "@/hooks/useLegalMoves";
import PromotionPicker from "@/components/PromotionPicker";

export interface ContestMistakeReport {
    ply: number;
    fen: string;
    played: string;
    expected: string;
}

interface ContestPuzzleBoardProps {
    fen: string;
    solution: string; // Space-separated UCI moves; the first one is the opponent's set-up move
    onMistake: (mistake: ContestMistakeReport) => void;
    onSolved: () => void;
    disabled?: boolean;
}

function applyUci(game: Chess, uci: string) {
    return game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
}

// Contest board: a wrong move is reported and taken back, and the child can try again from the same position.
// Remount it (change its React key) for each puzzle.
export default function ContestPuzzleBoard({ fen, solution, onMistake, onSolved, disabled }: ContestPuzzleBoardProps) {
    const moves = solution.split(" ").filter(Boolean);
    const [game, setGame] = useState(() => new Chess(fen));
    const [index, setIndex] = useState(0);
    const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
    const [flash, setFlash] = useState<"right" | "wrong" | null>(null);
    const [done, setDone] = useState(false);
    const finished = useRef(false);
    const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const orientation = new Chess(fen).turn() === "w" ? "black" : "white";

    function playOpponent(from: Chess, moveIndex: number) {
        const next = new Chess(from.fen());
        const move = applyUci(next, moves[moveIndex]);
        setGame(next);
        setLastMove({ from: move.from, to: move.to });
        setIndex(moveIndex + 1);
    }

    useEffect(() => {
        const timer = setTimeout(() => playOpponent(new Chess(fen), 0), 400);
        return () => {
            clearTimeout(timer);
            if (flashTimer.current) clearTimeout(flashTimer.current);
        };
        // The board is remounted for every puzzle.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    function showFlash(kind: "right" | "wrong") {
        setFlash(kind);
        if (flashTimer.current) clearTimeout(flashTimer.current);
        if (kind === "wrong") flashTimer.current = setTimeout(() => setFlash(null), 900);
    }

    function handleMove({ from, to, promotion }: { from: string; to: string; promotion?: string }) {
        if (disabled || finished.current || index === 0 || index >= moves.length) return false;
        const attempt = new Chess(game.fen());
        let move;
        try {
            move = attempt.move({ from, to, promotion });
        } catch {
            return false;
        }
        const expected = moves[index];
        const played = `${move.from}${move.to}${move.promotion ?? ""}`;
        // Any mate in one counts, like on Lichess.
        const correct = played === expected || (index === moves.length - 1 && attempt.isCheckmate());
        if (!correct) {
            showFlash("wrong");
            onMistake({ ply: index, fen: game.fen(), played, expected });
            return false;
        }
        setGame(attempt);
        setLastMove({ from: move.from, to: move.to });
        setIndex(index + 1);
        if (index + 1 >= moves.length) {
            finished.current = true;
            setDone(true);
            showFlash("right");
            setTimeout(onSolved, 450);
        } else {
            setTimeout(() => playOpponent(attempt, index + 1), 250);
        }
        return true;
    }

    const canMove = !disabled && !done && index % 2 === 1 && index < moves.length;
    const { onSquareClick, onPieceDrop, optionSquares, promotionChoice } = useLegalMoves({
        game,
        onMove: handleMove,
        choosePromotion: true,
        disabled: !canMove,
    });
    const squareStyles: Record<string, React.CSSProperties> = lastMove ? {
        [lastMove.from]: { backgroundColor: "rgba(255, 255, 0, 0.35)" },
        [lastMove.to]: { backgroundColor: "rgba(255, 255, 0, 0.55)" },
    } : {};

    return (
        <div className={`relative w-full aspect-square rounded-lg overflow-hidden border-4 transition-colors ${flash === "right" ? "border-green-500" : flash === "wrong" ? "border-red-500" : "border-gray-800"}`}>
            <Chessboard
                options={{
                    id: "contest-puzzle",
                    position: game.fen(),
                    boardOrientation: orientation,
                    onPieceDrop: (args) => { void onPieceDrop(args); return false; },
                    onSquareClick,
                    squareStyles: { ...squareStyles, ...optionSquares },
                    allowDragging: canMove && !promotionChoice,
                    animationDurationInMs: 150,
                }}
            />
            {promotionChoice && <PromotionPicker {...promotionChoice} />}
        </div>
    );
}

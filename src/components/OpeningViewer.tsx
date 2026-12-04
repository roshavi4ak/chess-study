"use client";

import { useState, useRef, useMemo, useEffect } from "react";
import { recordStudentActivity } from "@/lib/recordStudentActivity";
import { Chess } from "chess.js";
import { Chessboard, type ChessboardOptions } from "react-chessboard";
import { useLegalMoves } from "@/hooks/useLegalMoves";
import LichessAnalysisLink from "@/components/LichessAnalysisLink";
import PromotionPicker from "@/components/PromotionPicker";

interface OpeningViewerProps {
    openingId?: string;
    pgn: string;
}

export default function OpeningViewer({ openingId, pgn }: OpeningViewerProps) {
    return <OpeningViewerContent key={pgn} openingId={openingId} pgn={pgn} />;
}

function OpeningViewerContent({ openingId, pgn }: OpeningViewerProps) {
    // Opening line state
    const [{ history, startFen, endsInMate, loadError }] = useState(() => {
        const game = new Chess();
        const standardStart = game.fen();
        try {
            game.loadPgn(pgn);
            const moves = game.history({ verbose: true });
            return { history: moves.map(move => move.after), startFen: moves[0]?.before ?? game.fen(), endsInMate: game.isCheckmate(), loadError: false };
        } catch (error) {
            console.error("Error loading PGN:", error);
            return { history: [] as string[], startFen: standardStart, endsInMate: false, loadError: true };
        }
    });
    const [moveIndex, setMoveIndex] = useState(-1); // -1 = start position
    const [currentFen, setCurrentFen] = useState(startFen);
    const [playedFinalFen, setPlayedFinalFen] = useState<string | null>(null);
    const [message, setMessage] = useState(loadError ? "Error loading opening" : "Follow the opening line");
    const completed = useRef(false);
    useEffect(() => {
        if (!openingId || completed.current || moveIndex < 0 || moveIndex !== history.length - 1) return;
        completed.current = true;
        recordStudentActivity({ action: "openingComplete", subject: openingId });
    }, [history.length, moveIndex, openingId]);

    const handleMove = (move: { from: string; to: string; promotion?: string }) => {
        const { from, to, promotion } = move;
        setOptionSquares({});
        if (from === to) return false;

        // Create a temporary game from current position
        const tempGame = new Chess(currentFen);

        try {
            // Try to make the move
            const result = tempGame.move({
                from,
                to,
                promotion
            });

            if (!result) return false;

            const newFen = tempGame.fen();

            const nextIndex = moveIndex + 1;
            if (nextIndex < history.length) {
                const isFinalMove = nextIndex === history.length - 1;
                const alternateMate = isFinalMove && endsInMate && tempGame.isCheckmate();
                if (history[nextIndex] === newFen || alternateMate) {
                    setMoveIndex(nextIndex);
                    setCurrentFen(newFen);

                    if (isFinalMove) {
                        setPlayedFinalFen(newFen);
                        setMessage("✓ Opening complete!");
                    } else {
                        setMessage(`✓ Correct! Move ${Math.floor(nextIndex / 2) + 1}`);
                    }
                    return true;
                } else {
                    const wrongMessage = "❌ Incorrect move. Try again!";
                    const prompt = moveIndex === -1 ? "Follow the opening line" : `Move ${Math.floor(moveIndex / 2) + 1}`;
                    setMessage(wrongMessage);
                    setTimeout(() => {
                        setMessage(current => current === wrongMessage ? prompt : current);
                    }, 2000);
                    return false;
                }
            } else {
                // Past the opening line - allow free exploration
                setCurrentFen(newFen);
                setMessage("Exploring beyond the opening");
                return true;
            }
        } catch {
            return false;
        }
    };

    const { onSquareClick, optionSquares, setOptionSquares, onPieceDrop, promotionChoice, cancelPromotion } = useLegalMoves({
        game: useMemo(() => new Chess(currentFen), [currentFen]),
        onMove: handleMove,
        choosePromotion: true,
    });

    // Navigation handlers
    function handleNext() {
        if (moveIndex < history.length - 1) {
            const nextIndex = moveIndex + 1;
            setMoveIndex(nextIndex);
            setCurrentFen(nextIndex === history.length - 1 && playedFinalFen ? playedFinalFen : history[nextIndex]);
            setMessage(`Move ${Math.floor(nextIndex / 2) + 1}`);
        }
    }

    function handlePrev() {
        if (moveIndex > -1) {
            const prevIndex = moveIndex - 1;
            setMoveIndex(prevIndex);
            setCurrentFen(prevIndex === -1 ? startFen : history[prevIndex]);
            setMessage(prevIndex === -1 ? "Starting position" : `Move ${Math.floor(prevIndex / 2) + 1}`);
        }
    }

    function handleReset() {
        cancelPromotion();
        setMoveIndex(-1);
        setCurrentFen(startFen);
        setPlayedFinalFen(null);
        setMessage("Follow the opening line");
    }

    const chessboardOptions: ChessboardOptions = {
        position: currentFen,
        onPieceDrop: (args) => { void onPieceDrop(args); return false; },
        id: 'opening-viewer',
        onSquareClick,
        allowDragging: !promotionChoice,
        squareStyles: optionSquares
    };

    return (
        <div className="flex flex-col items-center space-y-6">
            <div className="relative w-full max-w-[600px] aspect-square">
                <Chessboard options={chessboardOptions} />
                {promotionChoice && <PromotionPicker {...promotionChoice} />}
            </div>

            <div className="flex flex-wrap justify-center gap-4">
                <button
                    onClick={handleReset}
                    className="px-4 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 transition-colors font-medium"
                    title="Reset to start"
                >
                    Reset
                </button>
                <button
                    onClick={handlePrev}
                    disabled={moveIndex === -1}
                    className="px-4 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
                    title="Previous move"
                >
                    ◀ Prev
                </button>
                <button
                    onClick={handleNext}
                    disabled={moveIndex === history.length - 1}
                    className="px-4 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
                    title="Next move"
                >
                    Next ▶
                </button>
                <LichessAnalysisLink fen={currentFen} />
            </div>

            <div className="text-center">
                <div className="text-lg font-medium text-gray-900 dark:text-white mb-1">
                    {message}
                </div>
                <div className="text-sm text-gray-500 dark:text-gray-400">
                    Position: {moveIndex === -1 ? "Start" : `${moveIndex + 1} / ${history.length}`}
                </div>
            </div>

            <div className="text-center text-sm text-gray-500 dark:text-gray-400 max-w-md">
                <p>Navigate with buttons or click pieces to practice the opening.</p>
                <p className="mt-1">Correct moves will advance the position automatically.</p>
            </div>
        </div>
    );
}

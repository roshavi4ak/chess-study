import { useState } from "react";
import type { Chess, Move, Square } from "chess.js";

type MoveInput = { from: string; to: string; promotion?: string };
type MoveHandler = (move: MoveInput) => boolean | Promise<boolean>;

export const promotionPieces = ["q", "r", "b", "n"] as const;
type PromotionPiece = (typeof promotionPieces)[number];

export function usePromotionChoice(game: Chess, onMove?: MoveHandler, disabled = false) {
    const [request, setRequest] = useState<{ game: Chess; move: Move } | null>(null);
    const pending = request && request.game === game && !disabled ? request : null;
    if (request && !pending) setRequest(null);

    function requestPromotion(move: Move) {
        setRequest({ game, move });
    }

    function cancelPromotion() {
        setRequest(null);
    }

    return {
        requestPromotion,
        cancelPromotion,
        promotionChoice: pending ? {
            color: pending.move.color,
            onChoose: (promotion: PromotionPiece) => {
                cancelPromotion();
                void onMove?.({ from: pending.move.from, to: pending.move.to, promotion });
            },
            onCancel: cancelPromotion,
        } : null,
    };
}

interface UseLegalMovesProps {
    game: Chess;
    onMove?: MoveHandler;
    boardOrientation?: "white" | "black";
    choosePromotion?: boolean;
    disabled?: boolean;
}

export function useLegalMoves({ game, onMove, choosePromotion = false, disabled = false }: UseLegalMovesProps) {
    const [moveFrom, setMoveFrom] = useState<Square | null>(null);
    const [optionSquares, setOptionSquares] = useState<Record<string, React.CSSProperties>>({});
    const { requestPromotion, promotionChoice, cancelPromotion } = usePromotionChoice(game, onMove, disabled);

    async function attemptMove(move: Move) {
        setMoveFrom(null);
        setOptionSquares({});
        if (move.promotion && choosePromotion && onMove) {
            requestPromotion(move);
            return false;
        }
        try {
            return await onMove?.({
                from: move.from,
                to: move.to,
                promotion: move.promotion ? "q" : undefined,
            }) ?? true;
        } catch (error) {
            console.error("Error during onMove callback:", error);
            return false;
        }
    }

    function getMoveOptions(square: Square) {
        const moves = game.moves({
            square,
            verbose: true,
        });

        if (moves.length === 0) {
            setOptionSquares({});
            return false;
        }

        const newSquares: Record<string, React.CSSProperties> = {};
        moves.map((move) => {
            const targetPiece = game.get(move.to);
            const sourcePiece = game.get(square);
            const isCapture = targetPiece && sourcePiece && targetPiece.color !== sourcePiece.color;

            newSquares[move.to] = {
                background: isCapture
                    ? "radial-gradient(circle, rgba(255, 0, 0, 0.4) 85%, transparent 85%)"
                    : "radial-gradient(circle, rgba(0, 0, 0, 0.3) 25%, transparent 25%)",
                borderRadius: "50%",
            };
            return move;
        });
        newSquares[square] = {
            background: "rgba(255, 255, 0, 0.4)",
        };
        setOptionSquares(newSquares);
        return true;
    }

    async function onSquareClick(args: string | { square: string | null }) {
        const square = typeof args === 'string' ? args : args?.square;
        if (!square || disabled || promotionChoice) return;

        const sq = square as Square;

        // If clicking same square, deselect
        if (moveFrom === sq) {
            setMoveFrom(null);
            setOptionSquares({});
            return;
        }

        // If we have a piece selected, try to move
        if (moveFrom) {
            // Check if clicked square is a valid available move for the selected piece
            // We can check if the square is in our optionSquares (except the self-highlight)
            // But better: check against legal moves
            const moves = game.moves({
                square: moveFrom,
                verbose: true
            });

            const foundMove = moves.find((m) => m.to === sq);

            if (foundMove) {
                await attemptMove(foundMove);
                return;
            }

            // If we clicked a different piece of our own color, select it instead
            const piece = game.get(sq);
            if (piece && piece.color === (game.turn())) {
                // proceed to select
            } else {
                // Clicked empty or opponent piece that wasn't a valid capture
                setMoveFrom(null);
                setOptionSquares({});
                return;
            }
        }

        // Select piece if it's ours (check turn or just component orientation/interactive logic?)
        // Usually we only show moves for the player whose turn it is
        const piece = game.get(sq);
        // Also check if it's the correct turn? 
        // For analysis/puzzles, we might want to see legal moves even if it's not "our" turn in a networked game?
        // But game.moves() respects the turn. 
        if (piece && piece.color === game.turn()) {
            setMoveFrom(sq);
            getMoveOptions(sq);
        } else {
            // If we clicked something else, clear
            setMoveFrom(null);
            setOptionSquares({});
        }
    }

    async function onPieceDrop(args: string | { sourceSquare: string; targetSquare: string | null }, targetSquare?: string) {
        if (disabled || promotionChoice) return false;
        // Handle both (source, target) and ({ sourceSquare, targetSquare })
        let source: Square;
        let target: Square | null;

        if (typeof args === 'object' && 'sourceSquare' in args) {
            source = args.sourceSquare as Square;
            target = args.targetSquare as Square | null;
        } else {
            // Fallback for direct calls if any
            source = args as Square;
            target = targetSquare as Square | undefined ?? null;
        }

        setMoveFrom(null);
        setOptionSquares({});
        if (onMove && source && target) {
            if (source === target) return false; // Same-square guard

            // Check if the move is legal
            const moves = game.moves({
                square: source,
                verbose: true
            });
            const foundMove = moves.find((m) => m.to === target);
            if (!foundMove) return false; // Illegal move, snap back

            return attemptMove(foundMove);
        }
        return true;
    }

    function onPieceClick(args: { square: string | null }) {
        // react-chessboard passes an object { piece, square }
        onSquareClick(args);
    }

    return {
        onSquareClick,
        onPieceClick,
        onPieceDrop,
        optionSquares,
        setOptionSquares, // Allow manual override/clear if needed
        promotionChoice,
        cancelPromotion,
        moveFrom
    };
}

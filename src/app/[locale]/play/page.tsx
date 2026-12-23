"use client";

import { recordStudentActivity } from "@/lib/recordStudentActivity";
import { useState, useRef, useEffect, useCallback } from "react";
import { Chess } from "chess.js";
import { signIn, useSession } from "next-auth/react";
import { Chessboard } from "react-chessboard";
import type { PieceDropHandlerArgs, PieceHandlerArgs, ChessboardOptions } from "react-chessboard";
import { getAvailableUsers, type AvailableUser } from "@/app/actions/users";
import {
    createLichessAIChallenge,
    createLichessUserChallenge,
    streamLichessGame,
    streamLichessEvents,
    makeLichessMove,
    acceptLichessChallenge,
    declineLichessChallenge,
    resignLichessGame,
    offerLichessDraw,
    type LichessLevel,
    type LichessGameState,
    type ChallengeOptions
} from "@/lib/lichessService";
import { useLegalMoves } from "@/hooks/useLegalMoves";
import { getLichessAccessToken, getCurrentUserLichessId } from "@/app/actions/lichess";
import { useTranslations } from "next-intl";
import { recordPlaySession } from "@/app/actions/play";
import { ChessnutSession } from "@/components/ChessnutSession";
import ActivityBoardPanel from "@/components/ActivityBoardPanel";
import { useActivityChessnut } from "@/hooks/useActivityChessnut";
import { copyGame } from "@/lib/chessTeaching";
import { lichessGameResult, replayGameMoves } from "@/lib/gameRecording";
import { useGameRecorder } from "@/hooks/useGameRecorder";

type GameMode = 'lichess' | 'friend';

interface IncomingChallenge {
    id: string;
    challengerName: string;
    challengerRating?: number;
    rated: boolean;
    timeControl: string;
    variant: string;
}

// Helper to format clock time
function formatTime(ms: number | undefined): string {
    if (ms === undefined) return '--:--';
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export default function PlayPage() {
    return <ChessnutSession><PlayContent /></ChessnutSession>;
}

function PlayContent() {
    const { data: session, status: sessionStatus } = useSession();
    const parentsOnly = session?.user?.role === "PARENT";
    const t = useTranslations("Play");
    const commonT = useTranslations("Common");
    const tGames = useTranslations("GameHistory");
    // Game state
    const [chessGame, setChessGame] = useState(() => new Chess());
    const chessGameRef = useRef(chessGame);
    const [chessPosition, setChessPosition] = useState(() => chessGame.fen());

    // Mode and difficulty
    const [gameMode, setGameMode] = useState<GameMode>('lichess');
    const [lichessLevel, setLichessLevel] = useState<LichessLevel>(3);

    // Status and errors
    const [status, setStatus] = useState<string>(t("makeYourMove"));
    const [error, setError] = useState<string>('');
    const [needsLogin, setNeedsLogin] = useState(false);

    // Board orientation
    const [boardOrientation, setBoardOrientation] = useState<'white' | 'black'>('white');

    // Player color for the current game (persisted throughout the game)
    const playerColorRef = useRef<'white' | 'black'>('white');
    const [playerColor, setPlayerColor] = useState<'white' | 'black'>('white');

    // Player info state
    const [whiteName, setWhiteName] = useState<string>(t("white"));
    const [blackName, setBlackName] = useState<string>(t("black"));
    const [whiteRating, setWhiteRating] = useState<number | undefined>();
    const [blackRating, setBlackRating] = useState<number | undefined>();
    const [whiteTime, setWhiteTime] = useState<number | undefined>();
    const [blackTime, setBlackTime] = useState<number | undefined>();

    // Clock countdown refs - for client-side countdown between Lichess updates
    const lastClockUpdateRef = useRef<number>(0);
    const clockIntervalRef = useRef<NodeJS.Timeout | null>(null);
    const whiteTimeRef = useRef<number | undefined>(undefined);
    const blackTimeRef = useRef<number | undefined>(undefined);

    // Lichess game refs
    const lichessGameIdRef = useRef<string | null>(null);
    const lichessCleanupRef = useRef<(() => void) | null>(null);
    const lichessEventCleanupRef = useRef<(() => void) | null>(null);
    const lichessTokenRef = useRef<string | null>(null);
    const [lichessGameStarted, setLichessGameStarted] = useState(false);

    // Friend Challenge State
    const [availableUsers, setAvailableUsers] = useState<AvailableUser[]>([]);
    const [selectedUser, setSelectedUser] = useState<string>('');
    const [challengeConfig, setChallengeConfig] = useState<ChallengeOptions>({
        rated: false,
        clock: { limit: 300, increment: 0 }, // 5+0 default
        color: 'random'
    });
    const [incomingChallenge, setIncomingChallenge] = useState<IncomingChallenge | null>(null);
    const [isWaitingForChallenge, setIsWaitingForChallenge] = useState(false);
    const myLichessIdRef = useRef<string | null>(null);
    const savedGamesRef = useRef(new Set<string>());
    const [gameFinished, setGameFinished] = useState(false);
    const [gameRound, setGameRound] = useState(0);
    const [finishedActivity, setFinishedActivity] = useState<{ id: string; moves: number } | null>(null);
    const submittingMove = useRef(false);
    const moveRequest = useRef(0);
    const [sendingMove, setSendingMove] = useState(false);
    const { record, gameSaveFailed, retryGameSave } = useGameRecorder();
    const lastRecordedState = useRef("");
    const gameRevision = useRef(0);

    const handleLichessGameState = useCallback(function handleLichessGameState(gameState: LichessGameState) {
        console.log('Lichess game state update:', gameState);

        if (gameState.playerColor) {
            setBoardOrientation(gameState.playerColor);
            setPlayerColor(gameState.playerColor);
            playerColorRef.current = gameState.playerColor;
        }

        if (gameState.whiteName) setWhiteName(gameState.whiteName);
        if (gameState.blackName) setBlackName(gameState.blackName);
        if (gameState.whiteRating !== undefined) setWhiteRating(gameState.whiteRating);
        if (gameState.blackRating !== undefined) setBlackRating(gameState.blackRating);

        if (gameState.wtime !== undefined) {
            setWhiteTime(gameState.wtime);
            whiteTimeRef.current = gameState.wtime;
            lastClockUpdateRef.current = Date.now();
        }
        if (gameState.btime !== undefined) {
            setBlackTime(gameState.btime);
            blackTimeRef.current = gameState.btime;
            lastClockUpdateRef.current = Date.now();
        }

        if (gameState.moves !== undefined) {
            try {
                const movesArray = gameState.moves.trim().split(/\s+/).filter(Boolean);
                const newGame = replayGameMoves(movesArray, gameState.initialFen);
                if (gameState.opponentAiLevel !== undefined) {
                    const { gameId, endReason, winner, initialFen } = gameState;
                    const snapshotKey = JSON.stringify([gameId, gameState.moves, endReason, winner]);
                    if (snapshotKey !== lastRecordedState.current) {
                        lastRecordedState.current = snapshotKey;
                        gameRevision.current = Math.max(Date.now(), gameRevision.current + 1);
                        record({
                            source: "lichess-ai", gameId, level: gameState.opponentAiLevel, color: playerColorRef.current,
                            revision: gameRevision.current, moves: movesArray, initialFen, endReason, winner,
                        });
                    }
                }
                chessGameRef.current = newGame;
                setChessGame(newGame);
                setChessPosition(newGame.fen());

                if (gameState.status === 'finished') {
                    setGameFinished(true);
                    const result = lichessGameResult({ ...gameState, color: playerColorRef.current });
                    const summary = result === "draw" ? t("draw") : gameState.winner && `${t("winner")}: ${t(gameState.winner)}`;
                    setStatus(summary ? `${t("gameFinished")} ${summary}` : t("gameFinished"));
                    // Count played games, including losses/draws; instant aborts earn no card progress.
                    if (movesArray.length >= 2) setFinishedActivity({ id: gameState.gameId, moves: movesArray.length });
                } else {
                    setGameFinished(false);
                    const currentTurn = newGame.turn();
                    const myTurn = playerColorRef.current === 'white' ? 'w' : 'b';
                    if (currentTurn === myTurn) setStatus(t("yourTurn"));
                    else setStatus(t("opponentThinking"));
                }
            } catch (err) {
                console.error('Error applying Lichess moves:', err);
                setError('Failed to sync game state');
            }
        }
    }, [t, record]);

    const connectToLichessGame = useCallback(function connectToLichessGame(gameId: string) {
        if (!lichessTokenRef.current || lichessGameIdRef.current === gameId) return;

        lichessCleanupRef.current?.();
        setStatus(t("connectingToLichess"));
        lichessGameIdRef.current = gameId;
        setLichessGameStarted(true);

        // Stream game events
        const cleanup = streamLichessGame(
            lichessTokenRef.current,
            gameId,
            myLichessIdRef.current,
            (gameState) => {
                if (lichessGameIdRef.current === gameId) handleLichessGameState(gameState);
            },
            (errorMsg) => {
                if (lichessGameIdRef.current !== gameId) return;
                setError(errorMsg);
                setStatus('');
            }
        );

        lichessCleanupRef.current = cleanup;
    }, [t, handleLichessGameState]);

    // Initialize Lichess event stream
    useEffect(() => {
        if (sessionStatus !== "authenticated") return;
        let cancelled = false;
        const initLichessStream = async () => {
            const token = await getLichessAccessToken();
            const myLichessId = await getCurrentUserLichessId();

            if (!cancelled && token && myLichessId) {
                lichessTokenRef.current = token;
                myLichessIdRef.current = myLichessId;

                // Fetch available users
                const users = await getAvailableUsers();
                if (cancelled) return;
                const isClubOpponent = (id: string | null | undefined) =>
                    !!id && users.some(user => user.lichessId?.toLowerCase() === id.toLowerCase());
                setAvailableUsers(users);
                if (users.length > 0) {
                    setSelectedUser(users[0].id);
                }

                // Start event stream
                lichessEventCleanupRef.current = streamLichessEvents(
                    token,
                    (event) => {
                        console.log('Lichess event:', event);
                        if (event.type === 'challenge') {
                            const challenge = event.challenge;
                            // Only show incoming challenges where I am the recipient (destUser)
                            // Filter out challenges I sent (where I'm the challenger)
                            if (challenge.status === 'created' &&
                                challenge.destUser &&
                                (!parentsOnly || isClubOpponent(challenge.challenger?.id)) &&
                                challenge.challenger?.id?.toLowerCase() !== myLichessId.toLowerCase()) {
                                // Incoming challenge from another user
                                setIncomingChallenge({
                                    id: challenge.id,
                                    challengerName: challenge.challenger?.name || 'Unknown',
                                    challengerRating: challenge.challenger?.rating,
                                    rated: challenge.rated || false,
                                    timeControl: challenge.timeControl?.show || 'Correspondence',
                                    variant: challenge.variant?.name || 'Standard'
                                });
                            }
                        } else if (event.type === 'gameStart') {
                            if (parentsOnly && event.game.opponent?.ai == null && !isClubOpponent(event.game.opponent?.id)) return;
                            // Game started!
                            const gameId = event.game.id;
                            // Only connect if we're not already connected to avoid double-stream error
                            if (gameId && !lichessGameIdRef.current) {
                                setIsWaitingForChallenge(false);
                                setIncomingChallenge(null);
                                // Don't change game mode - keep it as 'friend' if that's what it was

                                // Start streaming the game
                                connectToLichessGame(gameId);
                            }
                        }
                    },
                    (err, status) => {
                        if (status === 401) setNeedsLogin(true);
                        else console.error('Lichess event stream error:', err);
                    }
                );
            }
        };

        initLichessStream();

        return () => {
            cancelled = true;
            if (lichessCleanupRef.current) {
                lichessCleanupRef.current();
            }
            if (lichessEventCleanupRef.current) {
                lichessEventCleanupRef.current();
            }
        };
    }, [connectToLichessGame, parentsOnly, sessionStatus]);

    // Clock countdown effect - runs every 100ms to update the active player's clock
    useEffect(() => {
        // Only run countdown if game is started and we have clock times
        if (!lichessGameStarted || (whiteTimeRef.current === undefined && blackTimeRef.current === undefined)) {
            return;
        }

        // Start the countdown interval
        clockIntervalRef.current = setInterval(() => {
            const now = Date.now();
            const elapsed = now - lastClockUpdateRef.current;
            lastClockUpdateRef.current = now;

            // Determine whose turn it is
            const currentTurn = chessGameRef.current.turn(); // 'w' or 'b'

            // Decrement the active player's time
            if (currentTurn === 'w' && whiteTimeRef.current !== undefined) {
                const newTime = Math.max(0, whiteTimeRef.current - elapsed);
                whiteTimeRef.current = newTime;
                setWhiteTime(newTime);
            } else if (currentTurn === 'b' && blackTimeRef.current !== undefined) {
                const newTime = Math.max(0, blackTimeRef.current - elapsed);
                blackTimeRef.current = newTime;
                setBlackTime(newTime);
            }
        }, 100); // Update every 100ms for smooth countdown

        return () => {
            if (clockIntervalRef.current) {
                clearInterval(clockIntervalRef.current);
                clockIntervalRef.current = null;
            }
        };
    }, [lichessGameStarted, chessPosition]); // Re-run when game starts or position changes


    // Connect to an existing Lichess game
    // Check if a piece is draggable (only allow dragging your own pieces)
    function isDraggablePiece({ piece }: PieceHandlerArgs): boolean {
        // If no Lichess game is active, allow all pieces to be dragged
        if (!lichessGameStarted) return true;

        // piece format is like 'wP', 'bK' etc - first char is color
        const pieceColor = piece.pieceType[0] === 'w' ? 'white' : 'black';
        return pieceColor === playerColorRef.current;
    }

    async function startLichessGame() {
        setStatus(t("connectingToLichess"));
        setError('');
        try {
            const token = await getLichessAccessToken();
            if (!token) {
                setNeedsLogin(true);
                setStatus('');
                return;
            }
            lichessTokenRef.current = token;
            const gameId = await createLichessAIChallenge(token, lichessLevel, () => {
                setNeedsLogin(true);
            });
            if (!gameId) {
                setError(t("failedCreateGame"));
                setStatus('');
                return;
            }
            connectToLichessGame(gameId);
            setStatus(t("connectedGamedStarted"));
        } catch {
            setError(t("errorConnectingLichess"));
            setStatus('');
        }
    }

    async function startUserChallenge() {
        if (!selectedUser) {
            setError(t("selectUserToChallenge"));
            return;
        }
        setStatus(t("sendingChallenge"));
        setError('');
        setIsWaitingForChallenge(true);
        try {
            const token = await getLichessAccessToken();
            if (!token) {
                setError(t("loginToLichess"));
                setIsWaitingForChallenge(false);
                return;
            }
            const targetUser = availableUsers.find(u => u.id === selectedUser);
            if (!targetUser?.lichessId) {
                setError(t("noLichessId"));
                setIsWaitingForChallenge(false);
                return;
            }
            const result = await createLichessUserChallenge(token, targetUser.lichessId, challengeConfig);
            if (result.accepted) setStatus(t("challengeAccepted"));
            else {
                setError(t("challengeFailed", { reason: result.reason || commonT("unknown") }));
                setIsWaitingForChallenge(false);
                setStatus('');
            }
        } catch {
            setError(t("errorConnectingLichess"));
            setIsWaitingForChallenge(false);
        }
    }

    async function handleAcceptChallenge() {
        if (!incomingChallenge || !lichessTokenRef.current) return;
        const success = await acceptLichessChallenge(lichessTokenRef.current, incomingChallenge.id);
        if (success) setIncomingChallenge(null);
        else setError(t("failedAcceptChallenge"));
    }

    async function handleDeclineChallenge() {
        if (!incomingChallenge || !lichessTokenRef.current) return;
        const success = await declineLichessChallenge(lichessTokenRef.current, incomingChallenge.id);
        if (success) setIncomingChallenge(null);
        else setError(t("failedDeclineChallenge"));
    }

    async function sendLichessMove(from: string, to: string, promotion?: string) {
        if (!lichessTokenRef.current || !lichessGameIdRef.current) return false;
        const move = from + to + (promotion ? promotion : '');
        const success = await makeLichessMove(lichessTokenRef.current, lichessGameIdRef.current, move);
        if (!success) setError(t("failedSendMove"));
        return success;
    }

    function getGameOverMessage(game: Chess): string {
        if (game.isCheckmate()) {
            return game.turn() === 'w' ? t("checkmateBlackWins") : t("checkmateWhiteWins");
        } else if (game.isDraw()) {
            return t("draw");
        } else if (game.isStalemate()) {
            return t("stalemate");
        } else if (game.isThreefoldRepetition()) {
            return t("threefoldRepetition");
        } else if (game.isInsufficientMaterial()) {
            return t("insufficientMaterial");
        }
        return t("gameOver");
    }

    const handleMove = async (move: { from: string; to: string; promotion?: string }, physical = false) => {
        const { from, to, promotion } = move;
        setOptionSquares({});
        if ((board.enabled && !physical) || submittingMove.current || gameFinished) return false;
        if (!to) return false;
        if (from === to) return false;

        if (lichessGameStarted && (gameMode === 'lichess' || gameMode === 'friend')) {
            const currentTurn = chessGame.turn();
            const myTurn = playerColorRef.current === 'white' ? 'w' : 'b';
            if (currentTurn !== myTurn) {
                setError(t("notYourTurn"));
                return false;
            }
        }
        try {
            const before = chessGameRef.current;
            const attempt = copyGame(before);
            const played = attempt.move({ from, to, promotion: promotion ?? "q" });
            const gameId = lichessGameIdRef.current;
            if (lichessGameStarted) {
                const request = ++moveRequest.current;
                submittingMove.current = true; setSendingMove(true);
                const success = await sendLichessMove(from, to, played.promotion);
                if (request !== moveRequest.current || gameId !== lichessGameIdRef.current) return false;
                submittingMove.current = false; setSendingMove(false);
                const echoed = chessGameRef.current.history({ verbose: true })[before.history().length];
                const confirmedByStream = echoed?.from === from && echoed?.to === to && (echoed?.promotion ?? "") === (played.promotion ?? "");
                if (!success && !confirmedByStream) return false;
                // The stream may already contain both our move and the AI reply.
                if (chessGameRef.current.fen() !== before.fen()) { setError(''); return true; }
            }
            chessGameRef.current = attempt;
            setChessGame(attempt); setChessPosition(attempt.fen());
            setError('');
            if (attempt.isGameOver()) {
                setGameFinished(true);
                setStatus(getGameOverMessage(attempt));
                return true;
            }
            if (gameMode === 'lichess' || gameMode === 'friend') setStatus(t("waitingForOpponent"));
            return true;
        } catch { submittingMove.current = false; setSendingMove(false); return false; }
    };

    const { onSquareClick, onPieceClick, optionSquares, setOptionSquares, onPieceDrop } = useLegalMoves({
        game: chessGame,
        onMove: handleMove
    });
    const lastBoardMove = chessGame.history({ verbose: true }).at(-1);
    const mySide = playerColor === "white" ? "w" : "b";
    const boardReply = lastBoardMove && lastBoardMove.color !== mySide ? lastBoardMove.from + lastBoardMove.to + (lastBoardMove.promotion ?? "") : undefined;
    const board = useActivityChessnut({
        fen: chessPosition, active: gameMode === "lichess",
        canMove: !gameFinished && !sendingMove && (!lichessGameStarted || chessGame.turn() === mySide),
        onMove: move => handleMove(move, true), syncMove: boardReply,
        completion: gameFinished ? `${gameRound}:${chessPosition}` : undefined,
    });
    useEffect(() => {
        if (!finishedActivity || !board.ready || savedGamesRef.current.has(finishedActivity.id)) return;
        savedGamesRef.current.add(finishedActivity.id);
        void recordPlaySession({ kind: "MINIGAME", key: `freeplay:${finishedActivity.id}`, score: 1, details: { feature: "freeplay", moves: finishedActivity.moves } })
            .catch(error => { savedGamesRef.current.delete(finishedActivity.id); console.error("Failed to save game activity:", error); });
    }, [finishedActivity, board.ready]);

    const handlePieceDrop = ({ sourceSquare, targetSquare }: PieceDropHandlerArgs) => {
        if (!board.enabled) void onPieceDrop({ sourceSquare, targetSquare });
        return false;
    };

    function startNewGame(mode?: GameMode) {
        if ((mode ?? gameMode) === "friend") recordStudentActivity({ action: "freeplay", subject: "" });
        moveRequest.current++; submittingMove.current = false; setSendingMove(false);
        setGameFinished(false); setFinishedActivity(null); setGameRound(value => value + 1); board.reset();
        if (mode === "friend") board.disconnect(true);
        chessGameRef.current = new Chess();
        setChessGame(chessGameRef.current);
        setChessPosition(chessGameRef.current.fen());
        setError('');
        setStatus(t("makeYourMove"));
        setBoardOrientation('white');
        setPlayerColor('white');
        playerColorRef.current = 'white';
        setWhiteName(t("white"));
        setBlackName(t("black"));
        setWhiteRating(undefined);
        setBlackRating(undefined);
        setWhiteTime(undefined);
        setBlackTime(undefined);
        whiteTimeRef.current = undefined;
        blackTimeRef.current = undefined;
        lastClockUpdateRef.current = Date.now();
        if (clockIntervalRef.current) { clearInterval(clockIntervalRef.current); clockIntervalRef.current = null; }
        if (lichessCleanupRef.current) { lichessCleanupRef.current(); lichessCleanupRef.current = null; }
        lichessGameIdRef.current = null;
        setLichessGameStarted(false);
        setIsWaitingForChallenge(false);
        if (mode && mode !== gameMode) setGameMode(mode);
    }

    async function handleResign() {
        if (!lichessTokenRef.current || !lichessGameIdRef.current) return;
        const confirmed = window.confirm(t("confirmResign"));
        if (!confirmed) return;
        const success = await resignLichessGame(lichessTokenRef.current, lichessGameIdRef.current);
        if (!success) setError(t("failedResign"));
    }

    async function handleOfferDraw() {
        if (!lichessTokenRef.current || !lichessGameIdRef.current) return;
        const success = await offerLichessDraw(lichessTokenRef.current, lichessGameIdRef.current);
        if (success) setStatus(t("drawOfferSent"));
        else setError(t("failedOfferDraw"));
    }

    const chessboardOptions: ChessboardOptions = {
        position: chessPosition,
        onPieceDrop: handlePieceDrop,
        boardOrientation: boardOrientation,
        canDragPiece: args => !board.enabled && !sendingMove && isDraggablePiece(args),
        id: `play-vs-${gameMode}`,
        onSquareClick: !board.enabled && !sendingMove ? onSquareClick : undefined,
        onPieceClick: !board.enabled && !sendingMove ? onPieceClick : undefined,
        squareStyles: optionSquares
    };

    return (
        <main className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
            <div className="px-4 py-6 sm:px-0">
                <div className="mb-6 text-center">
                    <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-4">
                        {t("title")}
                    </h1>

                    {incomingChallenge && (
                        <div className="mb-6 p-4 bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 rounded-lg shadow-sm animate-pulse">
                            <h3 className="text-lg font-bold text-blue-800 dark:text-blue-200 mb-2">
                                {t("incomingChallenge")}
                            </h3>
                            <p className="text-blue-700 dark:text-blue-300 mb-4">
                                {t("challengeDetails", {
                                    name: incomingChallenge.challengerName,
                                    rating: incomingChallenge.challengerRating?.toString() || commonT("unknown"),
                                    rated: incomingChallenge.rated ? t("rated") : t("casual"),
                                    variant: incomingChallenge.variant,
                                    timeControl: incomingChallenge.timeControl
                                })}
                            </p>
                            <div className="flex justify-center gap-4">
                                <button
                                    onClick={handleAcceptChallenge}
                                    className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium transition-colors"
                                >
                                    {t("accept")}
                                </button>
                                <button
                                    onClick={handleDeclineChallenge}
                                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors"
                                >
                                    {t("decline")}
                                </button>
                            </div>
                        </div>
                    )}

                    <div className="flex justify-center gap-2 mb-4 flex-wrap">
                        <button
                            onClick={() => startNewGame('lichess')}
                            className={`px-4 py-2 rounded-lg font-medium transition-colors ${gameMode === 'lichess'
                                ? 'bg-blue-600 text-white'
                                : 'bg-gray-200 text-gray-700 hover:bg-gray-300 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600'
                                }`}
                        >
                            {t("lichessAI")}
                        </button>
                        <button
                            onClick={() => startNewGame('friend')}
                            className={`px-4 py-2 rounded-lg font-medium transition-colors ${gameMode === 'friend'
                                ? 'bg-blue-600 text-white'
                                : 'bg-gray-200 text-gray-700 hover:bg-gray-300 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600'
                                }`}
                        >
                            {t("challengeFriend")}
                        </button>
                    </div>

                    {gameMode === 'lichess' && (
                        <div className="flex justify-center items-center gap-2 mb-4">
                            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                                {t("level")}:
                            </label>
                            <select
                                value={lichessLevel}
                                onChange={(e) => setLichessLevel(parseInt(e.target.value) as LichessLevel)}
                                disabled={lichessGameStarted}
                                className="px-3 py-1 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white disabled:opacity-50"
                            >
                                <option value="1">{t("level")} 1</option>
                                <option value="2">{t("level")} 2</option>
                                <option value="3">{t("level")} 3</option>
                                <option value="4">{t("level")} 4</option>
                                <option value="5">{t("level")} 5</option>
                                <option value="6">{t("level")} 6</option>
                                <option value="7">{t("level")} 7</option>
                                <option value="8">{t("level")} 8</option>
                            </select>
                            {!lichessGameStarted && !needsLogin && (
                                <button
                                    onClick={startLichessGame}
                                    className="px-4 py-1 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium transition-colors"
                                >
                                    {t("start")}
                                </button>
                            )}
                        </div>
                    )}

                    {gameMode === 'friend' && (
                        <div className="max-w-md mx-auto mb-6 p-4 bg-gray-50 dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
                            {!lichessGameStarted && !isWaitingForChallenge ? (
                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                                            {t("selectOpponent")}
                                        </label>
                                        <select
                                            value={selectedUser}
                                            onChange={(e) => setSelectedUser(e.target.value)}
                                            className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                                        >
                                            {availableUsers.length === 0 && <option value="">{t("noOtherUsers")}</option>}
                                            {availableUsers.map(user => (
                                                <option key={user.id} value={user.id}>
                                                    {user.name || t("unnamedUser")} ({user.lichessId})
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                                                {t("timeControl")}
                                            </label>
                                            <select
                                                value={`${challengeConfig.clock?.limit}|${challengeConfig.clock?.increment}`}
                                                onChange={(e) => {
                                                    const [limit, increment] = e.target.value.split('|').map(Number);
                                                    setChallengeConfig({
                                                        ...challengeConfig,
                                                        clock: { limit, increment }
                                                    });
                                                }}
                                                className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                                            >
                                                <option value="60|0">1 min</option>
                                                <option value="180|0">3 min</option>
                                                <option value="180|2">3+2</option>
                                                <option value="300|0">5 min</option>
                                                <option value="300|3">5+3</option>
                                                <option value="600|0">10 min</option>
                                                <option value="900|10">15+10</option>
                                                <option value="1800|0">30 min</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                                                {t("color")}
                                            </label>
                                            <select
                                                value={challengeConfig.color}
                                                onChange={(e) => setChallengeConfig({ ...challengeConfig, color: e.target.value as ChallengeOptions["color"] })}
                                                className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                                            >
                                                <option value="random">{t("random")}</option>
                                                <option value="white">{t("white")}</option>
                                                <option value="black">{t("black")}</option>
                                            </select>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <input
                                            type="checkbox"
                                            id="rated"
                                            checked={challengeConfig.rated}
                                            onChange={(e) => setChallengeConfig({ ...challengeConfig, rated: e.target.checked })}
                                            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                        />
                                        <label htmlFor="rated" className="text-sm font-medium text-gray-700 dark:text-gray-300">
                                            {t("ratedGame")}
                                        </label>
                                    </div>

                                    <button
                                        onClick={startUserChallenge}
                                        disabled={needsLogin || availableUsers.length === 0}
                                        className="w-full px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white rounded-lg font-medium transition-colors"
                                    >
                                        {t("sendChallenge")}
                                    </button>
                                </div>
                            ) : isWaitingForChallenge ? (
                                <div className="text-center py-4">
                                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-2"></div>
                                    <p className="text-gray-600 dark:text-gray-400">{t("waitingForOpponentAccept")}</p>
                                    <button
                                        onClick={() => setIsWaitingForChallenge(false)}
                                        className="mt-2 text-sm text-red-600 hover:underline"
                                    >
                                        {commonT("cancel")}
                                    </button>
                                </div>
                            ) : (
                                <div className="text-center py-2 text-green-600 font-medium">
                                    {t("gameInProgress")}
                                </div>
                            )}
                        </div>
                    )}

                    {needsLogin && !lichessGameStarted && (
                        <div role="alert" className="mb-3 text-sm">
                            <p>{t("loginLichessToPlay")}</p>
                            <button type="button" className="mt-2 rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
                                onClick={() => signIn("lichess", { callbackUrl: window.location.href })}>
                                {t("reconnectLichess")}
                            </button>
                        </div>
                    )}

                    {status && (
                        <div className="text-sm font-medium text-blue-600 dark:text-blue-400 mb-2">
                            {status}
                        </div>
                    )}

                    {error && !needsLogin && (
                        <div className="text-sm font-medium text-red-600 dark:text-red-400 mb-2">
                            {error}
                        </div>
                    )}
                    {gameSaveFailed && (
                        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
                            {tGames("saveFailed")} <button type="button" className="underline" onClick={retryGameSave}>{tGames("retry")}</button>
                        </p>
                    )}
                </div>

                <div className="flex justify-center">
                    <div className="w-full max-w-[600px]">
                        {gameMode === "lichess" && <div className="mb-4"><ActivityBoardPanel board={board} reply={boardReply} /></div>}
                        {lichessGameStarted && (
                            <div className="flex justify-between items-center mb-2 p-3 bg-gray-100 dark:bg-gray-800 rounded-lg">
                                <div className="flex items-center gap-2">
                                    <div className={`w-4 h-4 rounded-full ${playerColor === 'white' ? 'bg-gray-900' : 'bg-white border border-gray-300'}`} />
                                    <span className="font-semibold text-gray-900 dark:text-white">
                                        {playerColor === 'white' ? blackName : whiteName}
                                    </span>
                                    {(playerColor === 'white' ? blackRating : whiteRating) && (
                                        <span className="text-sm text-gray-500">
                                            ({playerColor === 'white' ? blackRating : whiteRating})
                                        </span>
                                    )}
                                </div>
                                <div className={`px-3 py-1 rounded font-mono text-lg ${chessGame.turn() !== (playerColor === 'white' ? 'w' : 'b')
                                    ? 'bg-green-600 text-white'
                                    : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
                                    }`}>
                                    {formatTime(playerColor === 'white' ? blackTime : whiteTime)}
                                </div>
                            </div>
                        )}

                        <div className="aspect-square">
                            <Chessboard options={chessboardOptions} />
                        </div>

                        {lichessGameStarted && (
                            <div className="flex justify-between items-center mt-2 p-3 bg-gray-100 dark:bg-gray-800 rounded-lg">
                                <div className="flex items-center gap-2">
                                    <div className={`w-4 h-4 rounded-full ${playerColor === 'white' ? 'bg-white border border-gray-300' : 'bg-gray-900'}`} />
                                    <span className="font-semibold text-gray-900 dark:text-white">
                                        {playerColor === 'white' ? whiteName : blackName}
                                    </span>
                                    {(playerColor === 'white' ? whiteRating : blackRating) && (
                                        <span className="text-sm text-gray-500">
                                            ({playerColor === 'white' ? whiteRating : blackRating})
                                        </span>
                                    )}
                                    <span className="text-xs text-blue-500 ml-2">({t("you")})</span>
                                </div>
                                <div className={`px-3 py-1 rounded font-mono text-lg ${chessGame.turn() === (playerColor === 'white' ? 'w' : 'b')
                                    ? 'bg-green-600 text-white'
                                    : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
                                    }`}>
                                    {formatTime(playerColor === 'white' ? whiteTime : blackTime)}
                                </div>
                            </div>
                        )}

                        {lichessGameStarted && !status.startsWith(t("gameFinished")) && (
                            <div className="flex justify-center gap-4 mt-4">
                                <button
                                    onClick={handleOfferDraw}
                                    className="px-4 py-2 bg-gray-500 hover:bg-gray-600 text-white rounded-lg font-medium transition-colors"
                                >
                                    ½ {t("offerDraw")}
                                </button>
                                <button
                                    onClick={handleResign}
                                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors"
                                >
                                    🏳️ {t("resign")}
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                <div className="mt-8 text-center">
                    <button
                        onClick={() => startNewGame()}
                        className="px-6 py-2 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition-colors"
                    >
                        {t("newGame")}
                    </button>
                </div>

                <div className="mt-4 text-center text-sm text-gray-500">
                    <p>
                        {gameMode === 'lichess' && t("playingAgainstAI", { level: lichessLevel })}
                        {gameMode === 'friend' && t("playingAgainstFriend")}
                    </p>
                </div>
            </div>
        </main >
    );
}

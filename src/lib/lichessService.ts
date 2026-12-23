/**
 * Lichess Board API Service
 * Handles game creation, move streaming, and game state updates
 */

import { lichessEndReason } from "./gameRecording";

export type LichessLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface LichessGameState {
    gameId: string;
    fen: string;
    moves: string; // Space-separated UCI moves
    lastMove?: string;
    status: 'created' | 'started' | 'finished';
    winner?: 'white' | 'black' | 'draw';
    endReason?: string;
    initialFen?: string;
    opponentAiLevel?: number;
    playerColor?: 'white' | 'black'; // Which color the player is playing
    // Player info
    whiteName?: string;
    whiteRating?: number;
    blackName?: string;
    blackRating?: number;
    // Clock times in milliseconds
    wtime?: number;
    btime?: number;
}

interface LichessGameEvent {
    type: 'gameFull' | 'gameState' | 'chatLine';
    wtime?: number;
    btime?: number;
    id?: string;
    initialFen?: string;
    variant?: { key: string };
    white?: {
        id?: string;
        name?: string;
        aiLevel?: number;
        rating?: number;
    };
    black?: {
        id?: string;
        name?: string;
        aiLevel?: number;
        rating?: number;
    };
    state?: {
        moves: string;
        wtime?: number;
        btime?: number;
        status: string;
        winner?: LichessGameState["winner"];
    };
    moves?: string;
    status?: string;
    winner?: LichessGameState["winner"];
    challenge?: {
        id: string;
        url: string;
        status: string;
        challenger?: {
            id: string;
            name: string;
            rating?: number;
        };
        destUser?: {
            id: string;
            name: string;
            rating?: number;
        };
        variant?: {
            key: string;
            name: string;
        };
        rated?: boolean;
        speed?: string;
        timeControl?: {
            type: string;
            limit: number;
            increment: number;
            show?: string;
        };
        color?: 'white' | 'black' | 'random';
    };
}

export interface ChallengeOptions {
    rated: boolean;
    clock?: {
        limit: number;
        increment: number;
    };
    color?: 'white' | 'black' | 'random';
}

export interface ChallengeResult {
    gameId?: string;
    accepted: boolean;
    reason?: string;
}

export async function createLichessAIChallenge(
    accessToken: string,
    level: LichessLevel = 3,
    onUnauthorized?: () => void
): Promise<string | null> {
    try {
        const response = await fetch('https://lichess.org/api/challenge/ai', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({
                level: level.toString(),
                // No clock parameters = unlimited/correspondence time
            }),
        });

        if (response.status === 401) {
            onUnauthorized?.();
            return null;
        }
        if (!response.ok) {
            console.error('Failed to create Lichess AI challenge:', response.statusText);
            return null;
        }

        const data = await response.json();
        return data.id || null;
    } catch (error) {
        console.error('Error creating Lichess AI challenge:', error);
        return null;
    }
}

export async function createLichessUserChallenge(
    accessToken: string,
    username: string,
    options: ChallengeOptions
): Promise<ChallengeResult> {
    try {
        const body = new URLSearchParams();
        body.append('rated', options.rated.toString());
        if (options.clock) {
            body.append('clock.limit', options.clock.limit.toString());
            body.append('clock.increment', options.clock.increment.toString());
        }
        if (options.color) {
            body.append('color', options.color);
        }
        body.append('keepAliveStream', 'true');

        const response = await fetch(`https://lichess.org/api/challenge/${username}`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: body,
        });

        if (!response.ok) {
            console.error('Failed to create Lichess user challenge:', response.statusText);
            return { accepted: false, reason: response.statusText };
        }

        const reader = response.body?.getReader();
        const decoder = new TextDecoder();

        if (!reader) {
            return { accepted: false, reason: 'Failed to read response stream' };
        }

        // Read the stream until we get a result
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            const chunk = decoder.decode(value, { stream: true });
            const lines = chunk.split('\n');

            for (const line of lines) {
                if (!line.trim()) continue;
                try {
                    const data = JSON.parse(line);

                    // Initial response with challenge info
                    if (data.challenge) {
                        // Just waiting...
                        continue;
                    }

                    // Challenge accepted/declined
                    if (data.done) {
                        if (data.done === 'accepted') {
                            // The game ID is the same as the challenge ID, but we need to extract it from the initial response or just assume it's valid if we had one.
                            // Actually, for user challenges, the stream ends with {"done":"accepted"}.
                            // The game ID is usually provided in the initial challenge object.
                            // Let's parse the initial response properly.
                            // Wait, the first line IS the challenge object.
                            // Let's store the ID from the first line.
                        }
                    }

                    // If it's the challenge object (has 'id' and 'status'='created')
                    if (data.id && data.status === 'created') {
                        // This is the challenge details. Store ID.
                        // We continue reading for the outcome.
                        // But we can return the ID if we want to track it.
                        // However, we need to wait for acceptance.
                    }

                    // Re-evaluating the stream format based on docs:
                    // "When the challenge is accepted, declined or canceled, a message of the form {"done":"accepted"} is sent, then the connection is closed by the server."

                    // So we need to capture the ID from the first message, then wait for the "done" message.
                } catch (e) {
                    console.error('Error parsing challenge stream:', e);
                }
            }
        }

        // Since the stream reading above is complex to implement perfectly in one go without testing, 
        // let's try a simpler approach: 
        // 1. Create challenge WITHOUT keepAliveStream to get the ID.
        // 2. Poll or use the event stream to check status.
        // BUT the docs say "Challenges for realtime games expire after 20s if not accepted. To prevent that, use the keepAliveStream flag".
        // So we MUST use keepAliveStream.

        // Let's rewrite the reader loop to be more robust.

        return new Promise<ChallengeResult>(async (resolve) => {
            const reader = response.body?.getReader();
            if (!reader) {
                resolve({ accepted: false, reason: 'No reader' });
                return;
            }

            const decoder = new TextDecoder();
            let gameId: string | undefined;

            try {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;

                    const chunk = decoder.decode(value, { stream: true });
                    const lines = chunk.split('\n');

                    for (const line of lines) {
                        if (!line.trim()) continue;
                        try {
                            const data = JSON.parse(line);

                            if (data.id && data.status === 'created') {
                                gameId = data.id;
                            }


                            if (data.done === 'accepted') {
                                reader.releaseLock();  // Release the stream before resolving
                                resolve({ gameId, accepted: true });
                                return;
                            }

                            if (data.done === 'declined' || data.done === 'canceled') {
                                reader.releaseLock();  // Release the stream before resolving
                                resolve({ accepted: false, reason: data.done });
                                return;
                            }
                        } catch {
                            // ignore parse errors
                        }
                    }
                }
            } catch {
                resolve({ accepted: false, reason: 'Stream error' });
            }
        });

    } catch (error) {
        console.error('Error creating Lichess user challenge:', error);
        return { accepted: false, reason: 'Network error' };
    }
}

type LichessUserEvent =
    | { type: 'challenge'; challenge: NonNullable<LichessGameEvent['challenge']> }
    | { type: 'gameStart'; game: { id: string; opponent?: { id: string | null; ai?: number } } }
    | { type: 'challengeCanceled' | 'challengeDeclined' | 'gameFinish' };

export function streamLichessEvents(
    accessToken: string,
    onEvent: (event: LichessUserEvent) => void,
    onError: (error: string, status?: number) => void
): () => void {
    const abortController = new AbortController();

    const startStream = async () => {
        try {
            const response = await fetch('https://lichess.org/api/stream/event', {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                },
                signal: abortController.signal,
            });

            if (!response.ok) {
                onError(`Failed to connect to event stream: ${response.status}`, response.status);
                return;
            }

            const reader = response.body?.getReader();
            const decoder = new TextDecoder();

            if (!reader) return;

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const chunk = decoder.decode(value, { stream: true });
                const lines = chunk.split('\n');

                for (const line of lines) {
                    if (!line.trim()) continue;
                    try {
                        const event = JSON.parse(line);
                        onEvent(event);
                    } catch (e) {
                        console.error('Error parsing event:', e);
                    }
                }
            }
        } catch (error) {
            if (!(error instanceof Error && error.name === 'AbortError')) {
                console.error('Event stream error:', error);
                onError('Event stream connection lost');
            }
        }
    };

    startStream();

    return () => {
        abortController.abort();
    };
}

export async function acceptLichessChallenge(
    accessToken: string,
    challengeId: string
): Promise<boolean> {
    try {
        const response = await fetch(`https://lichess.org/api/challenge/${challengeId}/accept`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
            },
        });
        return response.ok;
    } catch (error) {
        console.error('Error accepting challenge:', error);
        return false;
    }
}

export async function declineLichessChallenge(
    accessToken: string,
    challengeId: string
): Promise<boolean> {
    try {
        const response = await fetch(`https://lichess.org/api/challenge/${challengeId}/decline`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
            },
        });
        return response.ok;
    } catch (error) {
        console.error('Error declining challenge:', error);
        return false;
    }
}

/**
 * Stream a Lichess game and receive real-time updates
 * Uses fetch with ReadableStream since EventSource doesn't support custom headers
 */
export function streamLichessGame(
    accessToken: string,
    gameId: string,
    myLichessId: string | null,
    onGameState: (state: LichessGameState) => void,
    onError: (error: string) => void
): () => void {
    const abortController = new AbortController();

    const startStream = async () => {
        try {
            const response = await fetch(
                `https://lichess.org/api/board/game/stream/${gameId}`,
                {
                    method: 'GET',
                    headers: {
                        'Authorization': `Bearer ${accessToken}`,
                    },
                    signal: abortController.signal,
                }
            );

            if (!response.ok) {
                onError(`Failed to connect to Lichess: ${response.status} ${response.statusText}`);
                return;
            }

            const reader = response.body?.getReader();
            const decoder = new TextDecoder();

            if (!reader) {
                onError('Failed to read Lichess stream');
                return;
            }

            let buffer = '';
            let initialFen: string | undefined;
            let opponentAiLevel: number | undefined;

            while (true) {
                const { done, value } = await reader.read();

                if (done) {
                    break;
                }

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() || '';

                for (const line of lines) {
                    if (line.trim() === '') continue;

                    try {
                        const data: LichessGameEvent = JSON.parse(line);

                        if (data.type === 'gameFull') {
                            // Initial game state
                            const moves = data.state?.moves || '';

                            // Detect player color
                            let playerColor: 'white' | 'black' = 'white';
                            if (data.white?.aiLevel) {
                                // Playing against AI as black
                                playerColor = 'black';
                            } else if (myLichessId) {
                                // User vs user game - check which side I'm on
                                if (data.black?.id?.toLowerCase() === myLichessId.toLowerCase()) {
                                    playerColor = 'black';
                                } else {
                                    playerColor = 'white';
                                }
                            }

                            initialFen = data.initialFen === "startpos" ? undefined : data.initialFen;
                            if (!data.variant || data.variant.key === "standard" || data.variant.key === "fromPosition") {
                                opponentAiLevel = (playerColor === "white" ? data.black : data.white)?.aiLevel;
                            }
                            const endReason = lichessEndReason(data.state?.status);

                            // Extract player names
                            const whiteName = data.white?.name || (data.white?.aiLevel ? `Stockfish Level ${data.white.aiLevel}` : 'White');
                            const blackName = data.black?.name || (data.black?.aiLevel ? `Stockfish Level ${data.black.aiLevel}` : 'Black');

                            onGameState({
                                gameId,
                                fen: '', // Will be calculated from moves
                                moves: moves,
                                lastMove: moves.split(' ').pop(),
                                status: endReason ? 'finished' : 'started',
                                endReason,
                                winner: data.state?.winner,
                                initialFen,
                                opponentAiLevel,
                                playerColor: playerColor,
                                whiteName: whiteName,
                                whiteRating: data.white?.rating,
                                blackName: blackName,
                                blackRating: data.black?.rating,
                                wtime: data.state?.wtime,
                                btime: data.state?.btime,
                            });
                        } else if (data.type === 'gameState') {
                            // Game state update
                            const moves = data.moves || data.state?.moves || '';
                            const endReason = lichessEndReason(data.status ?? data.state?.status);

                            onGameState({
                                gameId,
                                fen: '', // Will be calculated from moves
                                moves: moves,
                                lastMove: moves.split(' ').pop(),
                                status: endReason ? 'finished' : 'started',
                                endReason,
                                winner: data.winner ?? data.state?.winner,
                                initialFen,
                                opponentAiLevel,
                                // Clock times - available in gameState events
                                wtime: data.wtime ?? data.state?.wtime,
                                btime: data.btime ?? data.state?.btime,
                            });
                        }
                    } catch (error) {
                        console.error('Error parsing Lichess event:', error, 'Raw line:', line);
                    }
                }
            }
        } catch (error) {
            if (!(error instanceof Error && error.name === 'AbortError')) {
                console.error('Lichess stream error:', error);
                onError('Connection to Lichess lost');
            }
        }
    };

    // Start the stream
    startStream();

    // Return cleanup function
    return () => {
        abortController.abort();
    };
}

/**
 * Make a move on a Lichess game
 */
export async function makeLichessMove(
    accessToken: string,
    gameId: string,
    move: string
): Promise<boolean> {
    try {
        const response = await fetch(
            `https://lichess.org/api/board/game/${gameId}/move/${move}`,
            {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                },
            }
        );

        return response.ok;
    } catch (error) {
        console.error('Error making Lichess move:', error);
        return false;
    }
}

/**
 * Resign a Lichess game
 */
export async function resignLichessGame(
    accessToken: string,
    gameId: string
): Promise<boolean> {
    try {
        const response = await fetch(
            `https://lichess.org/api/board/game/${gameId}/resign`,
            {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                },
            }
        );

        return response.ok;
    } catch (error) {
        console.error('Error resigning Lichess game:', error);
        return false;
    }
}

/**
 * Offer or accept a draw in a Lichess game
 * If the opponent has already offered a draw, this accepts it
 */
export async function offerLichessDraw(
    accessToken: string,
    gameId: string,
    accept: boolean = true
): Promise<boolean> {
    try {
        const response = await fetch(
            `https://lichess.org/api/board/game/${gameId}/draw/${accept ? 'yes' : 'no'}`,
            {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                },
            }
        );

        return response.ok;
    } catch (error) {
        console.error('Error offering/accepting draw:', error);
        return false;
    }
}

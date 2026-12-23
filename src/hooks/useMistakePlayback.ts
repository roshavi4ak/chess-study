"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Chess } from "chess.js";
import { learningMove } from "@/lib/puzzleLearning";
import { mistakeStory, type FallenPiece, type MistakeStory } from "@/lib/mistakeStory";
import { trainingAnalysis } from "@/lib/trainingEngine";
import { playSound } from "@/lib/sounds";

const SHOW_MOVE_MS = 700;
const WARN_MS = 1000;
const SHOW_REPLY_MS = 3000;
const QUIET_MS = 600;
const ENGINE_DEPTH = 10;
const ENGINE_TIMEOUT_MS = 2500;

export interface MistakePlayback {
    fen: string;
    lastMove: { from: string; to: string };
    attacker: string | null; // gets the red frame
    fallen: FallenPiece | null;
}

async function findStory(fen: string, uci: string, signal: AbortSignal): Promise<MistakeStory> {
    const game = new Chess(fen);
    learningMove(game, uci);
    const analysis = game.isGameOver() ? null : await trainingAnalysis(game.fen(), signal, ENGINE_DEPTH, ENGINE_TIMEOUT_MS).catch(() => null);
    return mistakeStory(fen, uci, analysis?.pv[0] ? { move: analysis.pv[0], matesSoon: analysis.score.type === "mate" && analysis.score.value > 0 } : null);
}

// Plays out a wrong move on the main board: the move, the piece that punishes it, the reply, then back.
// `story` stays after the board rewinds, so the child can read why while trying again.
export function useMistakePlayback() {
    const [playback, setPlayback] = useState<MistakePlayback | null>(null);
    const [story, setStory] = useState<MistakeStory | null>(null);
    const search = useRef<AbortController | null>(null);
    const show = useRef<{ stop: AbortController; rewind: () => void } | null>(null);

    const clear = useCallback(() => {
        search.current?.abort();
        show.current?.stop.abort();
        search.current = null;
        show.current = null;
        setPlayback(null);
        setStory(null);
    }, []);
    useEffect(() => () => { search.current?.abort(); show.current?.stop.abort(); }, []);

    function finish() {
        const rewind = show.current?.rewind;
        show.current?.stop.abort();
        show.current = null;
        setPlayback(null);
        rewind?.();
    }

    function start(fen: string, uci: string, onRewind: () => void) {
        clear();
        const finding = search.current = new AbortController();
        const stop = new AbortController();
        show.current = { stop, rewind: onRewind };
        const game = new Chess(fen);
        const move = learningMove(game, uci);
        const lastMove = { from: move.from, to: move.to };
        const afterMove = game.fen();
        setPlayback({ fen: afterMove, lastMove, attacker: null, fallen: null });
        playSound(move.captured ? "capture" : "move");
        const pause = (ms: number) => new Promise<void>(resolve => {
            const timer = setTimeout(resolve, ms);
            stop.signal.addEventListener("abort", () => { clearTimeout(timer); resolve(); }, { once: true });
        });
        // Skipping stops the pictures only: the explanation shows at once, or as soon as it is known.
        let known: MistakeStory | null = null;
        const explain = () => { if (known && !finding.signal.aborted) setStory(known); };
        stop.signal.addEventListener("abort", explain, { once: true });
        const found = findStory(fen, uci, finding.signal).then(result => { known = result; if (stop.signal.aborted) explain(); return result; });
        void (async () => {
            const [result] = await Promise.all([found, pause(SHOW_MOVE_MS)]);
            if (stop.signal.aborted) return;
            explain();
            if (!("reply" in result)) {
                playSound("tryAgain");
                await pause(QUIET_MS);
            } else {
                setPlayback({ fen: afterMove, lastMove, attacker: result.reply.from, fallen: null });
                await pause(WARN_MS);
                if (stop.signal.aborted) return;
                playSound("capture");
                setPlayback({ fen: result.reply.fen, lastMove: { from: result.reply.from, to: result.reply.to }, attacker: result.reply.to, fallen: "fallen" in result ? result.fallen : null });
                await pause(SHOW_REPLY_MS);
            }
            if (!stop.signal.aborted) finish();
        })();
    }

    return { playback, story, start, skip: finish, clear };
}

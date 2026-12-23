"use client";

import type { CSSProperties } from "react";
import { useTranslations } from "next-intl";
import { defaultPieces } from "react-chessboard";
import { hidePiece, type MistakeStory } from "@/lib/mistakeStory";
import type { MistakePlayback } from "@/hooks/useMistakePlayback";

type Orientation = "white" | "black";

export function squareBox(square: string, orientation: Orientation): CSSProperties {
    const column = square.charCodeAt(0) - 97, row = 8 - Number(square[1]);
    const flip = orientation === "black";
    return { position: "absolute", width: "12.5%", height: "12.5%", left: `${(flip ? 7 - column : column) * 12.5}%`, top: `${(flip ? 7 - row : row) * 12.5}%` };
}

export const playbackPosition = (playback: MistakePlayback) =>
    playback.fallen?.piece.endsWith("K") ? hidePiece(playback.fen, playback.fallen.square) : playback.fen;

export const playbackSquares = (playback: MistakePlayback): Record<string, CSSProperties> => ({
    [playback.lastMove.from]: { backgroundColor: "rgba(170, 162, 0, 0.6)" },
    [playback.lastMove.to]: { backgroundColor: "rgba(206, 210, 107, 0.4)" },
});

// Drawn over the board while a wrong move is played out. A tap anywhere on the board skips it.
export function MistakeOverlay({ playback, text, orientation, onSkip }: { playback: MistakePlayback; text: string | null; orientation: Orientation; onSkip: () => void }) {
    const t = useTranslations("Mistake");
    const { attacker, fallen } = playback;
    // The sentence sits on the half of the board where nothing is happening.
    const attackerLow = !!attacker && (Number(attacker[1]) <= 4) === (orientation === "white");
    const Fallen = fallen ? defaultPieces?.[fallen.piece] : undefined;
    return (
        <button type="button" onClick={onSkip} aria-label={t("skip")} className="absolute inset-0 z-10 cursor-pointer overflow-hidden">
            {attacker && <span key={`frame-${attacker}`} aria-hidden className="fx-alarm rounded-sm border-4 border-red-600" style={squareBox(attacker, orientation)} />}
            {fallen && Fallen && (
                <span key={`fallen-${fallen.square}`} aria-hidden className={fallen.piece.endsWith("K") ? "fx-tip-over" : "fx-fall-off"} style={squareBox(fallen.square, orientation)}><Fallen /></span>
            )}
            {text && <span aria-hidden className={`fx-pop absolute inset-x-[6%] rounded-xl bg-gray-900/90 px-3 py-2 text-base font-bold text-white sm:text-lg ${attackerLow ? "top-[4%]" : "bottom-[4%]"}`}>{text}</span>}
        </button>
    );
}

export function useMistakeText() {
    const t = useTranslations("Mistake");
    return (story: MistakeStory) => story.kind !== "lost" ? t(story.kind)
        : story.gained ? t("lostFor", { piece: story.lost, gained: story.gained })
        : t(story.partial ? "lostPartial" : "lost", { piece: story.lost });
}

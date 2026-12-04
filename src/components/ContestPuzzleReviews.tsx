"use client";

import { useState } from "react";
import { Chess } from "chess.js";
import { useTranslations } from "next-intl";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import AttemptReview, { type ReviewAttempt } from "./AttemptReview";
import type { ContestResults } from "@/lib/contestResults";

// One collapsible card per contest puzzle: how the class did, the most common wrong moves, and each child's mistakes on a board.
export default function ContestPuzzleReviews({ results }: { results: ContestResults }) {
    const t = useTranslations("Contest");
    const [open, setOpen] = useState<number | null>(null);

    return (
        <div className="space-y-3">
            {results.puzzles.map(puzzle => {
                const cells = results.rows.map(row => row.cells[puzzle.index]);
                const clean = cells.filter(cell => cell?.solved && cell.mistakes === 0).length;
                const solved = cells.filter(cell => cell?.solved).length;
                const tried = cells.filter(cell => cell && cell.tries > 0).length;
                const mistakes = results.mistakes.filter(mistake => mistake.index === puzzle.index);
                const common = new Map<string, number>();
                for (const mistake of mistakes) common.set(mistake.playedSan, (common.get(mistake.playedSan) ?? 0) + 1);
                const topWrong = [...common.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
                const isOpen = open === puzzle.index;
                const attempts: ReviewAttempt[] = results.rows.flatMap(row => {
                    const own = mistakes.filter(mistake => mistake.userId === row.userId);
                    if (!own.length) return [];
                    return [{
                        id: row.userId,
                        student: `${row.name} · ${t("triesCount", { count: row.cells[puzzle.index]?.tries ?? own.length })}`,
                        at: own[own.length - 1].at,
                        success: !!row.cells[puzzle.index]?.solved,
                        statusLabel: row.cells[puzzle.index]?.solved ? t("statusSolved") : t("statusMistake"),
                        errors: own.map(mistake => ({ ply: mistake.ply, fen: mistake.fen, played: mistake.played, expected: [mistake.expected] })),
                    }];
                });
                return (
                    <article key={puzzle.index} className="bg-white dark:bg-gray-800 rounded-lg shadow">
                        <button type="button" onClick={() => setOpen(isOpen ? null : puzzle.index)} aria-expanded={isOpen}
                            className="w-full flex flex-wrap items-center gap-x-4 gap-y-1 p-4 text-left">
                            {isOpen ? <ChevronDown className="h-5 w-5 shrink-0" /> : <ChevronRight className="h-5 w-5 shrink-0" />}
                            <span className="font-bold">#{puzzle.index + 1} · {t(`kind_${(puzzle.kind ?? "puzzle")}`)}</span>
                            {puzzle.rating !== null && <span className="text-sm text-gray-500">{t("ratingValue", { rating: puzzle.rating })}</span>}
                            <span className="text-sm"><span className="text-green-600 font-bold">{clean}</span> {t("cleanShort")} · {t("solvedCount", { count: solved })} · {t("triedCount", { count: tried })} · <span className="text-red-600">{t("mistakesCount", { count: mistakes.length })}</span></span>
                            {topWrong.length > 0 && <span className="text-sm text-gray-500">{t("commonWrong")}: {topWrong.map(([san, times]) => `${san} ×${times}`).join(", ")}</span>}
                        </button>
                        {isOpen && (
                            <div className="px-4 pb-4 space-y-3">
                                {(!puzzle.kind || puzzle.kind === "puzzle") && <Link href={`/puzzles/${encodeURIComponent(puzzle.name)}`} prefetch={false} className="text-blue-600 dark:text-blue-400 underline">{t("openPuzzle")}</Link>}
                                {attempts.length ? (
                                    <AttemptReview fen={puzzle.fen} moves={puzzle.solution.split(/\s+/).filter(Boolean)} attempts={attempts} title={t("mistakesTitle")}
                                        orientation={(new Chess(puzzle.fen).turn() === "w") !== puzzle.startsWithOpponent ? "white" : "black"} />
                                ) : <p className="text-gray-500">{t("noMistakesHere")}</p>}
                            </div>
                        )}
                    </article>
                );
            })}
        </div>
    );
}

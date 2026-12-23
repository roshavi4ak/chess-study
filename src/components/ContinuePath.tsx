"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, Check, Gamepad2, GraduationCap, Puzzle, Repeat, Sparkles, Swords, Trophy, type LucideIcon } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getNextAdventures } from "@/app/actions/continue";
import type { MissionView } from "@/app/actions/mission";
import { buildContinuePath, type Adventures, type ContinueStop } from "@/lib/continuePath";
import { KING_LEVEL, findCurriculumLevel } from "@/lib/curriculum";
import { playSound } from "@/lib/sounds";
import Character from "./Character";
import { useHomeworkAssignment } from "./useHomeworkAssignment";

const ICONS: Record<ContinueStop["kind"], LucideIcon> = {
    homework: GraduationCap, puzzleReview: Repeat, review: Repeat, newLine: Sparkles, puzzles: Puzzle, level: Trophy, bot: Swords, game: Gamepad2, endgame: Gamepad2,
};
const HOP_AFTER_MS = 700;

function useStopText(mission: MissionView | null) {
    const t = useTranslations("Continue");
    const tMission = useTranslations("Mission");
    const tCategories = useTranslations("PuzzleCategories");
    const tLevels = useTranslations("Levels");
    const tBots = useTranslations("Bots");
    const tGames = useTranslations("MiniGames");
    const describeHomework = useHomeworkAssignment();
    return (stop: ContinueStop): { title: string; href: string } => {
        switch (stop.kind) {
            case "homework": {
                const item = mission?.homework.find(entry => entry.id === stop.id);
                const described = item && describeHomework(item);
                return { title: described?.title ?? t("homework"), href: described?.href ?? "/homework" };
            }
            case "puzzleReview": return { title: tMission("puzzleReviewTask"), href: "/puzzles/review" };
            case "review": return { title: t("review", { name: stop.name }), href: `/practices/${stop.practiceId}?review=1` };
            case "newLine": return { title: tMission("newLineTask", { practice: stop.name }), href: `/practices/${stop.practiceId}` };
            case "puzzles": {
                const theme = stop.tag && (tCategories.has(stop.tag) ? tCategories(stop.tag) : stop.tag);
                return {
                    title: theme ? t("puzzlesTheme", { count: stop.left, theme }) : t("puzzles", { count: stop.left }),
                    href: stop.tag ? `/puzzles/play?tag=${encodeURIComponent(stop.tag)}` : "/puzzles/play",
                };
            }
            case "level": {
                const level = findCurriculumLevel(stop.levelId) ?? KING_LEVEL;
                return { title: t("level", { name: level.id === KING_LEVEL.id ? tLevels("group_king") : tLevels("levelName", { group: tLevels(`group_${level.group}`), number: level.number }) }), href: "/levels" };
            }
            case "bot": return { title: t("bot", { name: tBots(`${stop.botId}Name`) }), href: `/play/bots?bot=${stop.botId}` };
            case "game": return { title: t("game", { name: tGames(`${stop.worldId}Name`) }), href: `/games/${stop.worldId}` };
            case "endgame": return { title: t("endgame"), href: "/fun/endgames" };
        }
    };
}

// One big button to the next task. Rook Toni hops along the day's path to show where the child is.
// `mission` is undefined while it loads and null when it could not be loaded.
export default function ContinuePath({ mission }: { mission: MissionView | null | undefined }) {
    const [adventures, setAdventures] = useState<Adventures | null | undefined>(undefined);
    useEffect(() => {
        getNextAdventures().then(setAdventures).catch(() => setAdventures(null));
    }, []);
    if (mission === undefined || adventures === undefined) return <div className="h-64 rounded-2xl bg-white shadow animate-pulse dark:bg-gray-800" />;
    return <Path mission={mission} adventures={adventures} />;
}

function Path({ mission, adventures }: { mission: MissionView | null; adventures: Adventures | null }) {
    const t = useTranslations("Continue");
    const text = useStopText(mission);
    const { stops, current, others } = useMemo(() => buildContinuePath(mission, adventures), [mission, adventures]);
    const [at, setAt] = useState(Math.max(0, current - 1));
    const [hopping, setHopping] = useState(false);
    useEffect(() => {
        if (current < 0) return;
        const timer = setTimeout(() => { setAt(current); setHopping(true); playSound("hop"); }, HOP_AFTER_MS);
        return () => clearTimeout(timer);
    }, [current]);

    if (current < 0) return null;
    const next = text(stops[current]);
    const place = (index: number) => `${((index + 0.5) / stops.length) * 100}%`;
    const edge = `${50 / stops.length}%`;
    return (
        <section aria-label={t("title")} className="rounded-2xl bg-gradient-to-b from-sky-100 to-emerald-100 p-4 shadow sm:p-6 dark:from-sky-950 dark:to-emerald-950">
            <div className="flex items-center justify-between gap-2">
                <h2 className="text-xl font-black text-gray-900 sm:text-2xl dark:text-white">{t(stops[current].kind === "level" ? "dayDone" : "title")}</h2>
                <div className="flex gap-3 pr-2"><Character who="sloth" mood="wave" className="h-12 w-12" /><Character who="lion" mood="wave" className="h-12 w-12" /></div>
            </div>
            <div className="relative mt-3 h-28" aria-hidden>
                <div className="absolute bottom-5 border-t-4 border-dashed border-amber-500/70" style={{ left: edge, right: edge }} />
                {stops.map((stop, index) => {
                    const Icon = stop.done ? Check : ICONS[stop.kind];
                    return <span key={index} style={{ left: place(index) }} className={`absolute bottom-0 flex h-11 w-11 -translate-x-1/2 items-center justify-center rounded-full border-4 ${stop.done ? "border-green-600 bg-green-500 text-white" : index === current ? "fx-glow border-green-600 bg-white text-green-700" : "border-gray-300 bg-white text-gray-500"}`}><Icon className="h-5 w-5" /></span>;
                })}
                <span data-testid="continue-piece" data-at={at} className="fx-travel absolute bottom-11 h-16 w-16 -translate-x-1/2" style={{ left: place(at) }}>
                    <span className={`block h-full w-full ${hopping ? "fx-hop" : ""}`}><Character who="rook" className="h-16 w-16" /></span>
                </span>
            </div>
            <Link href={next.href} className="mt-4 flex min-h-16 items-center justify-between gap-3 rounded-2xl bg-green-600 px-5 py-3 text-white shadow-lg hover:bg-green-700 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-green-600">
                <span className="min-w-0"><span className="block text-xl font-black">{t("button")}</span><span className="block break-words text-sm font-medium">{next.title}</span></span>
                <ArrowRight className="h-8 w-8 shrink-0" aria-hidden />
            </Link>
            {others.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-gray-700 dark:text-gray-300">{t("or")}</span>
                    {others.map(stop => { const other = text(stop); return <Link key={stop.kind} href={other.href} className="inline-flex min-h-11 items-center rounded-xl bg-white px-3 font-semibold text-gray-900 shadow-sm hover:bg-gray-50 dark:bg-gray-800 dark:text-white">{other.title}</Link>; })}
                </div>
            )}
        </section>
    );
}

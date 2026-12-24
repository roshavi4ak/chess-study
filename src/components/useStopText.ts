"use client";

import { useTranslations } from "next-intl";
import type { MissionView } from "@/app/actions/mission";
import type { ContinueStop } from "@/lib/continuePath";
import { KING_LEVEL, findCurriculumLevel } from "@/lib/curriculum";
import { useHomeworkAssignment } from "./useHomeworkAssignment";

// The words and the link for one stop on the child's path.
export function useStopText(mission: MissionView | null) {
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

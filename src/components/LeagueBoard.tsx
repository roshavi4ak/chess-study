"use client";

import { useFormatter, useTranslations } from "next-intl";
import type { LeagueView } from "@/app/actions/leagues";
import type { LeagueGroup } from "@/lib/leagueService";
import { MIN_GROUP_SIZE, MIN_PRACTICE_DAYS, MIN_PRACTICE_WEEKS, PROMOTE, type LeagueTierName } from "@/lib/leagues";
import ProfileLink from "@/components/ProfileLink";

export const TIER_ICON: Record<LeagueTierName, string> = { WOOD: "🪵", STONE: "🪨", BRONZE: "🥉", SILVER: "🥈", GOLD: "🥇", DIAMOND: "💎" };

function GroupTable({ group, highlight }: { group: LeagueGroup; highlight?: string }) {
    const t = useTranslations("Leagues");
    const tBoard = useTranslations("Leaderboard");
    return (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow overflow-hidden border border-gray-100 dark:border-gray-700">
            <div className="px-4 py-3 bg-gray-50 dark:bg-gray-900/50 font-bold">
                {group.mixed ? t("mixedGroup") : `${TIER_ICON[group.tier]} ${t("yourLeague", { tier: t(`tier_${group.tier}`) })}`}
            </div>
            <ol className="divide-y divide-gray-100 dark:divide-gray-700">
                {group.rows.map(row => (
                    <li key={row.id} className={`flex items-center justify-between gap-3 px-4 py-2.5 ${row.id === highlight ? "bg-blue-50 dark:bg-blue-900/30" : ""}`}>
                        <span className="flex items-center gap-2 min-w-0">
                            <span className="w-6 text-right font-black text-gray-400">{row.rank}</span>
                            <span className="font-medium truncate"><ProfileLink id={row.id}>{row.name || tBoard("anonymous")}</ProfileLink></span>
                            {row.promotes && <span className="text-xs font-bold text-green-700 dark:text-green-400 shrink-0">⬆️ {t("movingUp")}</span>}
                        </span>
                        <span className="tabular-nums whitespace-nowrap"><strong>{row.points}</strong> {t("points")}</span>
                    </li>
                ))}
            </ol>
        </div>
    );
}

export default function LeagueBoard({ view, currentUserId }: { view: LeagueView; currentUserId?: string }) {
    const t = useTranslations("Leagues");
    const format = useFormatter();
    const month = format.dateTime(new Date(`${view.monthStart}T12:00:00Z`), { month: "long", year: "numeric", timeZone: "UTC" });
    const me = view.myGroup?.rows.find(row => row.id === currentUserId);
    return (
        <div className="space-y-6">
            <div className="text-center space-y-1">
                <h2 className="text-3xl font-black">{t("monthlyTitle")}</h2>
                <p className="font-semibold capitalize">{month}</p>
                <p className="text-sm text-gray-600 dark:text-gray-300">{t("rules", { promote: PROMOTE, days: MIN_PRACTICE_DAYS, weeks: MIN_PRACTICE_WEEKS })}</p>
                <p className="text-sm text-gray-600 dark:text-gray-300">{t("practiceDayRule")}</p>
                <p className="text-sm text-gray-600 dark:text-gray-300">{t("splitRule", { size: MIN_GROUP_SIZE })}</p>
            </div>
            {!view.allGroups && (
                <div className="rounded-2xl bg-white dark:bg-gray-800 shadow p-4 flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">{TIER_ICON[view.myTier]} {t("yourLeague", { tier: t(`tier_${view.myTier}`) })}</p>
                    {view.weeklyBadge && <p className="text-sm text-amber-900 dark:text-amber-200">{TIER_ICON[view.weeklyBadge]} {t("weeklyBadge", { tier: t(`tier_${view.weeklyBadge}`) })}</p>}
                    <p className="basis-full text-sm text-gray-600 dark:text-gray-300">{t("practiceProgress", { days: me?.practiceDays ?? 0, weeks: me?.practiceWeeks ?? 0, dayGoal: MIN_PRACTICE_DAYS, weekGoal: MIN_PRACTICE_WEEKS })}</p>
                </div>
            )}
            {view.myGroup && <GroupTable group={view.myGroup} highlight={currentUserId} />}
            {!view.myGroup && !view.allGroups?.length && (
                <p className="text-center bg-white dark:bg-gray-800 rounded-2xl shadow p-6">{t("notPlaced")}</p>
            )}
            {view.allGroups && view.allGroups.length > 0 && (
                <div className="space-y-3">
                    <h3 className="text-lg font-bold">{t("allGroups")}</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {view.allGroups.map(group => <GroupTable key={group.tier} group={group} highlight={currentUserId} />)}
                    </div>
                </div>
            )}
        </div>
    );
}

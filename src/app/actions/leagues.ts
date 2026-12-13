"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { currentLeagueGroups, type LeagueGroup } from "@/lib/leagueService";
import type { LeagueTierName } from "@/lib/leagues";

export interface LeagueView {
    monthStart: string;
    monthEnd: string;
    myTier: LeagueTierName;
    weeklyBadge: LeagueTierName | null;
    myGroup: LeagueGroup | null;
    // Every group of the club, for its coaches only.
    allGroups: LeagueGroup[] | null;
}

export async function getLeagueView(): Promise<LeagueView | null> {
    const session = await auth();
    if (!session?.user?.id) return null;
    try {
        const { monthStart, monthEnd, groups } = await currentLeagueGroups(session.user.clubId ?? null);
        const membership = await prisma.leagueMembership.findUnique({ where: { userId: session.user.id }, select: { tier: true, monthlyTier: true } });
        return {
            monthStart,
            monthEnd,
            myTier: membership?.monthlyTier ?? "WOOD",
            weeklyBadge: membership && membership.tier !== "WOOD" ? membership.tier : null,
            myGroup: groups.find(group => group.rows.some(row => row.id === session.user!.id)) ?? null,
            allGroups: session.user.role === "COACH" ? groups : null,
        };
    } catch (error) {
        // Usually the league tables do not exist yet.
        console.error("[Leagues] Could not load leagues:", error);
        return null;
    }
}

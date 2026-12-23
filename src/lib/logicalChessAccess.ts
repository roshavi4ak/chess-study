import { prisma } from "@/lib/db";
import type { Viewer } from "@/lib/clubAccess";
import { logicalChessLessons } from "@/lib/logicalChess";

export async function visibleLogicalChessLessons(viewer: Viewer | null) {
    if (viewer?.role === "COACH" || viewer?.role === "PARENT") return logicalChessLessons;
    if (!viewer?.clubIds.length) return [];
    const unlocks = await prisma.logicalChessUnlock.findMany({
        where: { clubId: { in: viewer.clubIds } },
        select: { gameId: true },
    });
    const visible = new Set(unlocks.map(unlock => unlock.gameId));
    return logicalChessLessons.filter(lesson => visible.has(lesson.id));
}

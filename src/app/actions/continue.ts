"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { nextAdventures, type Adventures } from "@/lib/continuePath";
import { loadLevel } from "@/lib/levelProgress";

// What the signed-in child could do next: their level, the next bot, a mini-game world and the endgames.
export async function getNextAdventures(): Promise<Adventures | null> {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) return null;
    const [level, rows] = await Promise.all([
        loadLevel(userId).catch(() => null),
        prisma.playSession.groupBy({ by: ["key"], where: { userId, kind: { in: ["BOT_GAME", "MINIGAME"] } }, _max: { score: true } }).catch(error => {
            console.error("[Continue] Could not load play history:", error);
            return [];
        }),
    ]);
    return nextAdventures(level?.currentId ?? null, Object.fromEntries(rows.map(row => [row.key, row._max.score ?? 0])));
}

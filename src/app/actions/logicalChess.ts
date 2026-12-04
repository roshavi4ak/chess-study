"use server";

import { revalidatePath } from "next/cache";
import { getCoachContext } from "@/lib/clubAccess";
import { prisma } from "@/lib/db";
import { logicalChessLessons } from "@/lib/logicalChess";

export async function setLogicalChessUnlock(clubId: string, gameId: string, unlocked: boolean): Promise<boolean> {
    const coach = await getCoachContext();
    if (!coach || coach.clubId !== clubId || typeof unlocked !== "boolean"
        || !logicalChessLessons.some(lesson => lesson.id === gameId)) return false;

    if (unlocked) {
        await prisma.logicalChessUnlock.createMany({ data: { clubId, gameId }, skipDuplicates: true });
    } else {
        await prisma.logicalChessUnlock.deleteMany({ where: { clubId, gameId } });
    }
    revalidatePath("/[locale]/fun/logical-chess", "page");
    revalidatePath("/[locale]/fun/logical-chess/[game]", "page");
    return true;
}

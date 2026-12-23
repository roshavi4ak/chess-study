"use server";

import { auth } from "@/auth";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getExcludedLichessIds } from "@/lib/leaderboardExclusions";
import { PARENTS_CLUB_ID } from "@/lib/accountRoles";
import { moveToParentsClub } from "@/lib/parentClubMembership";
import { revalidatePath } from "next/cache";

export interface AvailableUser {
    id: string;
    name: string | null;
    image: string | null;
    lichessId: string | null;
}

export async function getAvailableUsers(): Promise<AvailableUser[]> {
    const session = await auth();
    // Children only see opponents from their own club.
    if (!session?.user?.id || !session.user.clubId) return [];

    try {
        const users = await prisma.user.findMany({
            where: {
                memberships: { some: { clubId: session.user.clubId } },
                role: session.user.clubId === PARENTS_CLUB_ID ? "PARENT" : { not: "PARENT" },
                lichessId: {
                    not: null,
                    notIn: await getExcludedLichessIds(),
                },
                id: {
                    not: session.user.id,
                },
            },
            select: {
                id: true,
                name: true,
                image: true,
                lichessId: true,
            },
        });

        return users;
    } catch (error) {
        console.error("Error fetching available users:", error);
        return [];
    }
}

export async function updateUserName(name: string, requestedRole: Role = "STUDENT") {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) throw new Error("Unauthorized");
    const cleanName = typeof name === "string" ? name.trim() : "";
    if (!cleanName || cleanName.length > 100) throw new Error("Enter a name between 1 and 100 characters");
    if (requestedRole !== "STUDENT" && requestedRole !== "COACH" && requestedRole !== "PARENT") throw new Error("Invalid role");

    await prisma.$transaction(async database => {
        await database.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
        const user = await database.user.findUniqueOrThrow({
            where: { id: userId },
            select: { role: true, isNameSet: true },
        });
        const nameData = { name: cleanName, isNameSet: true };
        if (user.isNameSet || user.role === "COACH") {
            await database.user.update({ where: { id: userId }, data: nameData });
            return;
        }
        if (user.role === "PARENT" || requestedRole === "PARENT") {
            await moveToParentsClub(database, userId, user.role, nameData);
            return;
        }
        await database.user.update({
            where: { id: userId },
            data: {
                ...nameData,
                teacherRequested: requestedRole === "COACH",
            },
        });
    });
    revalidatePath("/[locale]", "layout");
    return { success: true };
}

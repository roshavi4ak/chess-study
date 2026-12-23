import type { Prisma, Role } from "@prisma/client";
import { PARENTS_CLUB, PARENTS_CLUB_ID } from "@/lib/accountRoles";

// The caller holds the user's row lock. Remove school memberships before changing
// the role, then add the Parents membership under the new role.
export async function moveToParentsClub(
    database: Prisma.TransactionClient,
    userId: string,
    currentRole: Role,
    profile?: Pick<Prisma.UserUpdateInput, "name" | "isNameSet">,
) {
    await database.club.upsert({ where: { id: PARENTS_CLUB_ID }, update: {}, create: PARENTS_CLUB });
    if (currentRole === "STUDENT") {
        await database.familyInvite.deleteMany({ where: { userId } });
        await database.familyLink.deleteMany({ where: { studentId: userId } });
    }
    if (currentRole !== "PARENT") {
        await database.challengeTeamMember.deleteMany({ where: { userId } });
        await database.clubTeamMember.deleteMany({ where: { userId } });
    }
    await database.clubMembership.deleteMany({ where: { userId, clubId: { not: PARENTS_CLUB_ID } } });
    await database.user.update({
        where: { id: userId },
        data: { ...profile, role: "PARENT", teacherRequested: false, clubId: PARENTS_CLUB_ID },
    });
    await database.clubMembership.upsert({
        where: { userId_clubId: { userId, clubId: PARENTS_CLUB_ID } },
        update: {},
        create: { userId, clubId: PARENTS_CLUB_ID },
    });
}

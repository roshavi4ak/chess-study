import type { Prisma } from "@prisma/client";

export const PARENTS_CLUB_ID = "system-parents";

// The children of one club. Without a club there is nobody to compare with, so it matches no one.
export function clubStudentsWhere(clubId: string | null | undefined): Prisma.UserWhereInput {
    return clubId ? { role: "STUDENT", memberships: { some: { clubId } } } : { id: { in: [] } };
}

export function clubPlayersWhere(clubId: string | null | undefined): Prisma.UserWhereInput {
    return clubId === PARENTS_CLUB_ID
        ? { role: "PARENT", memberships: { some: { clubId } } }
        : clubStudentsWhere(clubId);
}

export interface ClubChoice { id: string; name: string }

// A stale or forged preference cannot grant membership. Keep the current club when it is still valid.
export function activeClubId(preferred: string | null | undefined, clubs: ClubChoice[]): string | null {
    return clubs.find(club => club.id === preferred)?.id ?? clubs[0]?.id ?? null;
}

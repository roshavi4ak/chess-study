import type { Role } from "@prisma/client";
import { PARENTS_CLUB_ID } from "./clubScope";

export { PARENTS_CLUB_ID };
export const PARENTS_CLUB = { id: PARENTS_CLUB_ID, name: "Parents", joinCode: "system:parents:no-invite" };

export function isClubPlayer(role: Role | undefined) {
    return role === "STUDENT" || role === "PARENT";
}

export function canHostCompetition(role: Role | undefined, clubId: string | null | undefined) {
    return !!clubId && (clubId === PARENTS_CLUB_ID ? role === "PARENT" : role === "COACH");
}

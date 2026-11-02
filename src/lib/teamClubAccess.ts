import { getViewer } from "@/lib/clubAccess";

// Shared activities are visible in every participating club. Management requires all of them.
export const sharedClubScope = (clubIds: string[]) => ({ clubs: { some: { clubId: { in: clubIds } } } });
export const managedClubScope = (clubIds: string[]) => ({ clubs: { some: { clubId: { in: clubIds } }, every: { clubId: { in: clubIds } } } });

export async function requirePlanningCoach() {
    const viewer = await getViewer();
    if (!viewer || viewer.role !== "COACH" || !viewer.clubIds.length) throw new Error("Unauthorized");
    return { coachId: viewer.id, clubIds: viewer.clubIds, activeClubId: viewer.clubId };
}

export async function requirePlanningClubs(input?: string[]) {
    const coach = await requirePlanningCoach();
    const requested = input ?? (coach.activeClubId ? [coach.activeClubId] : []);
    if (!Array.isArray(requested) || requested.length > 200 || requested.some(id => typeof id !== "string" || !id || id.length > 200)) throw new Error("Invalid clubs");
    const clubIds = [...new Set(requested)].sort();
    if (!clubIds.length || clubIds.some(id => !coach.clubIds.includes(id))) throw new Error("Unknown club");
    return { coachId: coach.coachId, clubIds, clubId: coach.activeClubId && clubIds.includes(coach.activeClubId) ? coach.activeClubId : clubIds[0] };
}

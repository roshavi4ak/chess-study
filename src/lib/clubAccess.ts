import type { Role } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { clubStudentsWhere } from "@/lib/clubScope";
import { isLeaderboardAdmin } from "@/lib/leaderboardExclusions";

// Every query that reads or changes another child's data goes through these helpers, so a coach only
// ever reaches the children of their own club. Missing or foreign clubs fail closed (nothing is found).

// The site owner creates clubs and appoints coaches; it is the same account that edits hidden leaderboard accounts.
export const isSiteAdmin = isLeaderboardAdmin;

export { clubStudentsWhere };

export interface Viewer {
    id: string;
    role: Role;
    clubId: string | null;
    clubIds: string[];
    lichessId: string | null;
}

export interface CoachContext {
    coachId: string;
    clubId: string;
}

export async function getViewer(): Promise<Viewer | null> {
    const session = await auth();
    const user = session?.user;
    if (!user?.id) return null;
    return { id: user.id, role: user.role, clubId: user.clubId ?? null, clubIds: (user.clubs ?? []).map(club => club.id), lichessId: user.lichessId ?? null };
}

export const coachContextOf = (viewer: Viewer | null): CoachContext | null =>
    viewer?.role === "COACH" && viewer.clubId ? { coachId: viewer.id, clubId: viewer.clubId } : null;

// For pages: null when the viewer is not a coach with a club.
export async function getCoachContext() {
    return coachContextOf(await getViewer());
}

// For server actions.
export async function requireCoach(): Promise<CoachContext> {
    const coach = await getCoachContext();
    if (!coach) throw new Error("Unauthorized");
    return coach;
}

export async function requireSiteAdmin(): Promise<Viewer> {
    const viewer = await getViewer();
    if (!viewer || !isSiteAdmin(viewer.lichessId)) throw new Error("Unauthorized");
    return viewer;
}

export async function isStudentOfClub(clubId: string, studentId: unknown) {
    if (typeof studentId !== "string" || !studentId || studentId.length > 200) return false;
    return !!(await prisma.user.findFirst({ where: { id: studentId, ...clubStudentsWhere(clubId) }, select: { id: true } }));
}

// A coach acting on one child: the child must be a student of the coach's club.
export async function requireCoachOf(studentId: unknown): Promise<CoachContext> {
    const coach = await requireCoach();
    if (!(await isStudentOfClub(coach.clubId, studentId))) throw new Error("Unknown student");
    return coach;
}

"use server";

import { Prisma, type Role } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { clubStudentsWhere, getViewer, requireCoach, requireCoachOf, requireSiteAdmin } from "@/lib/clubAccess";
import { cleanClubName, newJoinCode, normalizeJoinCode } from "@/lib/clubCodes";

const ADMIN_PAGE = "/[locale]/admin/clubs";
const CLUB_PAGE = "/[locale]/coach/club";

async function lockUser(database: Prisma.TransactionClient, userId: string) {
    await database.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
}

// Retries on the (very unlikely) clash with another club's code.
async function withFreshJoinCode<T>(write: (joinCode: string) => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
        try {
            return await write(newJoinCode());
        } catch (error) {
            if (attempt < 5 && error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") continue;
            throw error;
        }
    }
}

// ----- Children -----

export type JoinClubResult = { ok: true; clubName: string } | { ok: false; reason: "signIn" | "notFound" | "coach" };

// Joining adds a membership. Existing clubs, their rosters and the child's progress stay in place.
export async function joinClub(codeOrLink: string): Promise<JoinClubResult> {
    const viewer = await getViewer();
    if (!viewer) return { ok: false, reason: "signIn" };
    const code = normalizeJoinCode(codeOrLink);
    const club = code ? await prisma.club.findUnique({ where: { joinCode: code }, select: { id: true, name: true } }) : null;
    if (!club) return { ok: false, reason: "notFound" };
    // Coaches are appointed by the site admin, never through an invite link.
    if (viewer.role !== "STUDENT") return { ok: false, reason: "coach" };
    const joined = await prisma.$transaction(async database => {
        await lockUser(database, viewer.id);
        const user = await database.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { role: true } });
        if (user.role !== "STUDENT") return false;
        await database.clubMembership.upsert({
            where: { userId_clubId: { userId: viewer.id, clubId: club.id } },
            create: { userId: viewer.id, clubId: club.id }, update: {},
        });
        await database.user.update({ where: { id: viewer.id }, data: { clubId: club.id } });
        return true;
    });
    if (!joined) return { ok: false, reason: "coach" };
    revalidatePath("/[locale]", "layout");
    return { ok: true, clubName: club.name };
}

// A preference only: membership is checked on the server before selecting a club.
export async function switchActiveClub(clubId: string) {
    const viewer = await getViewer();
    if (!viewer || typeof clubId !== "string" || !clubId || clubId.length > 200) throw new Error("Unauthorized");
    await prisma.$transaction(async database => {
        await lockUser(database, viewer.id);
        if (!(await database.clubMembership.findUnique({ where: { userId_clubId: { userId: viewer.id, clubId } } }))) throw new Error("Unknown club");
        await database.user.update({ where: { id: viewer.id }, data: { clubId } });
    });
    revalidatePath("/[locale]", "layout");
}

// ----- Coaches -----

export interface ClubMember {
    id: string;
    name: string | null;
    image: string | null;
    lichessId: string | null;
}

export interface MyClub {
    name: string;
    joinCode: string;
    coaches: ClubMember[];
    students: ClubMember[];
}

export async function getMyClub(): Promise<MyClub> {
    const { clubId } = await requireCoach();
    const member = { id: true, name: true, image: true, lichessId: true } as const;
    const [club, coaches, students] = await Promise.all([
        prisma.club.findUniqueOrThrow({ where: { id: clubId }, select: { name: true, joinCode: true } }),
        prisma.user.findMany({ where: { memberships: { some: { clubId } }, role: "COACH" }, select: member, orderBy: { name: "asc" } }),
        prisma.user.findMany({ where: clubStudentsWhere(clubId), select: member, orderBy: { name: "asc" } }),
    ]);
    return { ...club, coaches, students };
}

// Old invite links stop working, e.g. after one was shared too widely.
export async function regenerateJoinCode() {
    const { clubId } = await requireCoach();
    await withFreshJoinCode(joinCode => prisma.club.update({ where: { id: clubId }, data: { joinCode } }));
    revalidatePath(CLUB_PAGE, "page");
}

// The child keeps their account and progress; they just stop being part of this club.
export async function removeStudentFromClub(studentId: string) {
    const { clubId } = await requireCoachOf(studentId);
    await prisma.$transaction(async database => {
        await lockUser(database, studentId);
        await database.clubMembership.deleteMany({ where: { userId: studentId, clubId } });
        const remaining = await database.clubMembership.findMany({ where: { userId: studentId }, select: { clubId: true } });
        await database.clubTeamMember.deleteMany({ where: { userId: studentId, team: { clubs: { none: { clubId: { in: remaining.map(member => member.clubId) } } } } } });
        const user = await database.user.findUniqueOrThrow({ where: { id: studentId }, select: { clubId: true } });
        if (user.clubId === clubId) {
            const next = await database.clubMembership.findFirst({ where: { userId: studentId }, orderBy: { club: { name: "asc" } } });
            await database.user.update({ where: { id: studentId }, data: { clubId: next?.clubId ?? null } });
        }
    });
    revalidatePath("/[locale]", "layout");
    revalidatePath(CLUB_PAGE, "page");
    revalidatePath("/[locale]/coach/dashboard", "page");
}

// ----- Site admin -----

export interface AdminClub {
    id: string;
    name: string;
    joinCode: string;
    studentCount: number;
    coaches: ClubMember[];
}

export interface AdminUser extends ClubMember {
    role: Role;
    clubIds: string[];
}

export interface AdminOverview {
    query: string;
    role: Role | "";
    club: string;
    sort: "coaches-first" | "name-asc" | "name-desc";
    clubs: AdminClub[];
    // Search results, or the first accounts so existing members can be added to another club too.
    users: AdminUser[];
}

const USER_LIMIT = 100;

export async function getAdminOverview(query = "", filters: { role?: string; club?: string; sort?: string } = {}): Promise<AdminOverview> {
    await requireSiteAdmin();
    const search = query.trim().slice(0, 60);
    const role = filters.role === "COACH" || filters.role === "STUDENT" ? filters.role : "";
    const sort = filters.sort === "name-asc" || filters.sort === "name-desc" ? filters.sort : "coaches-first";
    const memberFields = { id: true, name: true, image: true, lichessId: true } as const;
    const userFields = { ...memberFields, role: true, memberships: { select: { clubId: true } } } as const;
    const clubs = await prisma.club.findMany({
        orderBy: { name: "asc" },
        select: {
            id: true, name: true, joinCode: true,
            memberships: { where: { user: { role: "COACH" } }, select: { user: { select: memberFields } }, orderBy: { user: { name: "asc" } } },
            _count: { select: { memberships: { where: { user: { role: "STUDENT" } } } } },
        },
    });
    const club = filters.club === "none" ? "none" : clubs.find(entry => entry.id === filters.club)?.id ?? "";
    const users = await prisma.user.findMany({
        where: {
            ...(search && { OR: [{ name: { contains: search, mode: "insensitive" } }, { lichessId: { contains: search.toLowerCase() } }] }),
            ...(role && { role }),
            ...(club && { memberships: club === "none" ? { none: {} } : { some: { clubId: club } } }),
        },
        select: userFields,
        orderBy: [
            ...(sort === "coaches-first" ? [{ role: "desc" } as const] : []),
            { name: { sort: sort === "name-desc" ? "desc" : "asc", nulls: "last" } },
            { id: "asc" },
        ],
        take: USER_LIMIT,
    });
    return {
        query: search,
        role,
        club,
        sort,
        clubs: clubs.map(({ memberships, _count, ...club }) => ({ ...club, coaches: memberships.map(member => member.user), studentCount: _count.memberships })),
        users: users.map(({ memberships, ...user }) => ({ ...user, clubIds: memberships.map(member => member.clubId) })),
    };
}

export async function createClub(name: string) {
    await requireSiteAdmin();
    const clean = cleanClubName(name);
    if (!clean) throw new Error("Name required");
    await withFreshJoinCode(joinCode => prisma.club.create({ data: { name: clean, joinCode } }));
    revalidatePath(ADMIN_PAGE, "page");
}

export async function renameClub(id: string, name: string) {
    await requireSiteAdmin();
    const clean = cleanClubName(name);
    if (!clean) throw new Error("Name required");
    await prisma.club.update({ where: { id }, data: { name: clean } });
    revalidatePath(ADMIN_PAGE, "page");
}

// Changes the complete membership set, preserving the active club and rosters of retained clubs.
export async function setMembership(userId: string, input: { role: Role; clubIds: string[] }) {
    await requireSiteAdmin();
    if (input.role !== "STUDENT" && input.role !== "COACH") throw new Error("Invalid role");
    if (!Array.isArray(input.clubIds) || input.clubIds.length > 200 || input.clubIds.some(id => typeof id !== "string" || !id || id.length > 200)) throw new Error("Invalid clubs");
    const clubIds = [...new Set(input.clubIds)].sort();
    if (input.role === "COACH" && !clubIds.length) throw new Error("A coach needs a club");
    await prisma.$transaction(async database => {
        await lockUser(database, userId);
        if (await database.club.count({ where: { id: { in: clubIds } } }) !== clubIds.length) throw new Error("Unknown club");
        const user = await database.user.findUniqueOrThrow({ where: { id: userId }, select: { clubId: true } });
        await database.clubTeamMember.deleteMany({ where: { userId, ...(input.role === "STUDENT" && clubIds.length ? { team: { clubs: { none: { clubId: { in: clubIds } } } } } : {}) } });
        await database.clubMembership.deleteMany({ where: { userId, clubId: { notIn: clubIds } } });
        await database.clubMembership.createMany({ data: clubIds.map(clubId => ({ userId, clubId })), skipDuplicates: true });
        const clubId = user.clubId && clubIds.includes(user.clubId) ? user.clubId : clubIds[0] ?? null;
        await database.user.update({ where: { id: userId }, data: { role: input.role, clubId } });
    });
    revalidatePath("/[locale]", "layout");
    revalidatePath(ADMIN_PAGE, "page");
}

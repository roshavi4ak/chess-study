import { createHash, randomBytes } from "node:crypto";
import type { Prisma, Role } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";

type FamilyRole = Extract<Role, "PARENT" | "STUDENT">;
type FamilyViewer = { id: string; role: FamilyRole };

const DAY = 86_400_000;
const hashCode = (code: string) => createHash("sha256").update(code).digest("hex");
export const familyAccountFields = { id: true, name: true, lichessId: true } as const;
export const familyLinkRoles = { parent: { role: "PARENT" }, student: { role: "STUDENT" } } as const;

export async function getFamilyViewer(): Promise<FamilyViewer | null> {
    const user = (await auth())?.user;
    return user?.id && (user.role === "PARENT" || user.role === "STUDENT")
        ? { id: user.id, role: user.role } : null;
}

function participant(viewer: FamilyViewer) {
    return viewer.role === "PARENT" ? { parentId: viewer.id } : { studentId: viewer.id };
}

export async function loadFamilyLinks(viewer: FamilyViewer) {
    return prisma.familyLink.findMany({
        where: { ...participant(viewer), ...familyLinkRoles },
        select: {
            id: true, approvedAt: true, requestedBy: true,
            parent: { select: familyAccountFields }, student: { select: familyAccountFields },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
}

export function activeFamilyInvite(userId: string) {
    return prisma.familyInvite.findFirst({
        where: { userId, expiresAt: { gt: new Date() } },
        select: { expiresAt: true },
    });
}

async function lockRoles(database: Prisma.TransactionClient, ids: string[]) {
    const [first, second = first] = ids;
    const rows = await database.$queryRaw<{ id: string; role: Role }[]>`
        SELECT id, role FROM "User" WHERE id IN (${first}, ${second}) ORDER BY id FOR UPDATE
    `;
    return new Map(rows.map(({ id, role }) => [id, role]));
}

export async function createFamilyInvite(viewer: FamilyViewer) {
    const code = randomBytes(16).toString("hex").toUpperCase();
    return prisma.$transaction(async database => {
        if ((await lockRoles(database, [viewer.id])).get(viewer.id) !== viewer.role) return null;
        const data = { codeHash: hashCode(code), expiresAt: new Date(Date.now() + DAY) };
        await database.familyInvite.upsert({
            where: { userId: viewer.id }, create: { userId: viewer.id, ...data }, update: data,
        });
        return code.match(/.{8}/g)!.join("-");
    });
}

export async function redeemFamilyInvite(viewer: FamilyViewer, rawCode: string) {
    const code = rawCode.trim().replace(/[\s-]/g, "").toUpperCase();
    if (!/^[0-9A-F]{32}$/.test(code)) return false;
    const codeHash = hashCode(code);
    return prisma.$transaction(async database => {
        const invite = await database.familyInvite.findUnique({ where: { codeHash }, select: { userId: true } });
        if (!invite || invite.userId === viewer.id) return false;
        const [parentId, studentId] = viewer.role === "PARENT" ? [viewer.id, invite.userId] : [invite.userId, viewer.id];
        const roles = await lockRoles(database, [parentId, studentId]);
        if (roles.get(parentId) !== "PARENT" || roles.get(studentId) !== "STUDENT") return false;
        const used = await database.familyInvite.deleteMany({ where: { codeHash, expiresAt: { gt: new Date() } } });
        if (!used.count) return false;
        await database.familyLink.createMany({ data: { parentId, studentId, requestedBy: viewer.id }, skipDuplicates: true });
        return true;
    });
}

export function cancelFamilyInvite(viewer: FamilyViewer) {
    return prisma.familyInvite.deleteMany({ where: { userId: viewer.id } });
}

export function approveFamilyLink(viewer: FamilyViewer, id: string) {
    return prisma.familyLink.updateMany({
        where: { id, ...participant(viewer), ...familyLinkRoles, requestedBy: { not: viewer.id }, approvedAt: null },
        data: { approvedAt: new Date(), approvedBy: viewer.id },
    });
}

export function removeFamilyLink(viewer: FamilyViewer, id: string) {
    return prisma.familyLink.deleteMany({ where: { id, ...participant(viewer) } });
}

export async function connectFamilyAsOwner(ownerId: string, parentId: string, studentId: string) {
    return prisma.$transaction(async database => {
        const roles = await lockRoles(database, [parentId, studentId]);
        if (roles.get(parentId) !== "PARENT" || roles.get(studentId) !== "STUDENT") return false;
        const approval = { approvedAt: new Date(), approvedBy: ownerId };
        await database.familyLink.createMany({
            data: { parentId, studentId, requestedBy: ownerId, ...approval }, skipDuplicates: true,
        });
        await database.familyLink.updateMany({ where: { parentId, studentId, approvedAt: null }, data: approval });
        return true;
    });
}

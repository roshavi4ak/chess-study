"use server";

import { Prisma } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { beatenSince, canFinish, doneTasks, readSave, TOWER_LEVELS, towerKey, type TowerKit, type TowerPuzzle } from "@/lib/tower";

const PUZZLES = 24;

async function requireUserId() {
    const session = await auth();
    if (!session?.user?.id) throw new Error("Unauthorized");
    return session.user.id;
}

const checkLevel = (level: number) => {
    if (!Number.isInteger(level) || level < 0 || level >= TOWER_LEVELS.length) throw new Error("Invalid tower level");
};

export async function getTowerPuzzles(level: number, after: number): Promise<TowerPuzzle[]> {
    await requireUserId();
    checkLevel(level);
    if (!Number.isInteger(after) || after < 0 || after > 4000) throw new Error("Invalid rating");
    const { loadTowerPuzzles } = await import("@/lib/towerKit");
    return loadTowerPuzzles(level, after, PUZZLES);
}

// Everything for a new climb, or to go on with a saved one whose last puzzle was rated `after`.
export async function loadTower(level: number, after = 0): Promise<TowerKit> {
    const puzzles = await getTowerPuzzles(level, after);
    const { towerKit } = await import("@/lib/towerKit");
    return { ...towerKit(level), puzzles };
}

// Keeps the climb, so the child can go on another day and on another device. A monster beaten since the last save
// counts as one finished game.
export async function saveTower(input: unknown) {
    const userId = await requireUserId();
    const save = readSave(input);
    if (!save) throw new Error("Invalid climb");
    const before = await prisma.towerClimb.findUnique({ where: { userId }, select: { state: true } });
    const monster = beatenSince(readSave(before?.state), save);
    const state = save as unknown as Prisma.InputJsonObject;
    await prisma.$transaction([
        prisma.towerClimb.upsert({ where: { userId }, create: { userId, state }, update: { state } }),
        ...(monster ? [prisma.playSession.create({ data: { userId, kind: "TOWER", key: `${towerKey(save.level)}:${monster}`, score: save.fought, won: true } })] : []),
    ]);
}

// The top of the last tower. It counts once, because the saved climb ends with it.
export async function finishTower(input: { done: unknown; topRating: number; streakBest: number }) {
    const userId = await requireUserId();
    const row = await prisma.towerClimb.findUnique({ where: { userId }, select: { state: true } });
    // Already counted: the first answer got lost on the way.
    if (!row) return;
    const save = readSave(row.state);
    if (!canFinish(save)) throw new Error("This climb is not finished");
    // The last fight's own numbers pass the same checks as a saved climb.
    const last = readSave({ ...save, done: input.done, topRating: input.topRating, streakBest: input.streakBest }) ?? save;
    const { done, topRating, streakBest, learned, fell } = last;
    await prisma.$transaction(async tx => {
        const { count } = await tx.towerClimb.deleteMany({ where: { userId } });
        if (!count) return;
        await tx.playSession.create({ data: { userId, kind: "TOWER", key: towerKey(save.level), score: doneTasks(done), won: true, details: { done, topRating, streakBest, learned, fell } } });
    });
}

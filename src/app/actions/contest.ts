"use server";

import { Prisma } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { findRace, getRaceActivityTasks } from "@/lib/raceState";
import { LATE_GRACE_MS, racePhase, randomRaceCode } from "@/lib/puzzleRace";
import { normalizeContestSettings, type ContestSettingsInput } from "@/lib/puzzleContest";
import { ACTIVITY_KINDS, activityTasks, applyUci, contestKind, contestQuizSection, contestTaskKey, gradeTask, MAX_ACTIVITY_SECTIONS, matchesOpeningSelection, taskPosition, validContestSectionCounts, validOpeningSelection, type ActivityTask, type ContestSection, type OpeningLineOption } from "@/lib/activityContest";
import { makeNotationQuestion, NOTATION_LEVELS } from "@/lib/notationTrainer";
import { ENDGAME_LESSONS } from "@/lib/endgameLessons";
import { WORLDS } from "@/lib/miniGames";
import soloPuzzles from "@/lib/soloChessPuzzles.json";
import { Chess } from "chess.js";
import { canHostCompetition } from "@/lib/accountRoles";

async function requireContestHost() {
    const session = await auth();
    const user = session?.user;
    if (!user?.id) throw new Error("Unauthorized");
    if (!user.clubId || !canHostCompetition(user.role, user.clubId)) throw new Error("You cannot host a contest in this club");
    return { id: user.id, clubId: user.clubId };
}

function puzzleFilter(settings: ContestSettingsInput) {
    const tagFilter = settings.tags.length ? Prisma.sql`AND tags && ${settings.tags}::text[]` : Prisma.empty;
    return Prisma.sql`WHERE rating BETWEEN ${settings.minRating} AND ${settings.maxRating} ${tagFilter}`;
}

// How many puzzles match the coach's choices (shown while setting a contest up).
export async function countContestPuzzles(input: ContestSettingsInput): Promise<number> {
    await requireContestHost();
    const settings = normalizeContestSettings(input);
    const rows = await prisma.$queryRaw<{ count: bigint }[]>(Prisma.sql`SELECT count(*) AS count FROM "Puzzle" ${puzzleFilter(settings)}`);
    return Number(rows[0]?.count ?? 0);
}

async function unusedCode(db: Pick<Prisma.TransactionClient, "puzzleRace"> = prisma) {
    for (let attempt = 0; attempt < 30; attempt++) {
        const code = randomRaceCode();
        const latest = await db.puzzleRace.findFirst({ where: { code }, orderBy: { createdAt: "desc" }, select: { startsAt: true, endsAt: true } });
        if (!latest || racePhase(latest, new Date()) === "finished") return code;
    }
    throw new Error("No free contest code, please try again");
}

// Picks the puzzles once, so every child gets exactly the same ones, easiest first.
export async function createContest(input: ContestSettingsInput): Promise<{ code: string }> {
    const user = await requireContestHost();
    const settings = normalizeContestSettings(input);
    const puzzles = await prisma.$queryRaw<{ id: string; rating: number }[]>(Prisma.sql`
        SELECT id, rating FROM "Puzzle" ${puzzleFilter(settings)}
        ORDER BY random()
        LIMIT ${settings.count}
    `);
    if (puzzles.length < settings.count) {
        throw new Error(`Only ${puzzles.length} puzzles match these choices. Widen the rating range or pick more categories.`);
    }
    puzzles.sort((a, b) => a.rating - b.rating);
    const code = await unusedCode();
    await prisma.puzzleRace.create({
        data: {
            code,
            hostId: user.id,
            clubId: user.clubId,
            mode: "CONTEST",
            puzzleIds: puzzles.map(puzzle => puzzle.id),
            durationSec: settings.minutes * 60,
            tiebreak: settings.tiebreak,
            settings: { minRating: settings.minRating, maxRating: settings.maxRating, tags: settings.tags },
        },
    });
    return { code };
}

export async function listContestPractices() {
    await requireContestHost();
    return prisma.practice.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } });
}

type BoardActivityTask = Extract<ActivityTask, { moves: string[] }>;

function boardTask(kind: "puzzle" | "opening" | "endgame", id: string, fen: string, line: string[], opponentStarts: boolean, name?: string, rating?: number): BoardActivityTask | null {
    const moves = [...line];
    try {
        const board = new Chess(fen);
        if (opponentStarts) applyUci(board, moves.shift() ?? "");
        const start = board.fen();
        // The task ends on the player's last move.
        if (moves.length % 2 === 0) moves.pop();
        if (!moves.length) return null;
        for (const move of moves) applyUci(board, move);
        return { kind, id, fen: start, moves, ...(name ? { name } : {}), ...(rating !== undefined ? { rating } : {}) };
    } catch {
        return null;
    }
}

async function loadContestOpeningLines(practiceId: string) {
    const practice = await prisma.practice.findUnique({
        where: { id: practiceId },
        select: {
            name: true,
            playerColor: true,
            nodes: { select: { id: true, parentId: true, fen: true, move: true, lineNumber: true }, orderBy: [{ order: "asc" }, { id: "asc" }] },
        },
    });
    if (!practice) return [];
    const byId = new Map(practice.nodes.map(node => [node.id, node]));
    const parents = new Set(practice.nodes.map(node => node.parentId));
    return practice.nodes.filter(node => !parents.has(node.id)).flatMap(leaf => {
        let node = leaf;
        const moves: string[] = [];
        while (node.parentId && moves.length < 100) {
            const parent = byId.get(node.parentId);
            if (!parent || !node.move) return [];
            moves.push(node.move);
            node = parent;
        }
        if (node.parentId) return [];
        const opponentStarts = node.fen.split(" ")[1] !== (practice.playerColor === "WHITE" ? "w" : "b");
        const task = boardTask("opening", leaf.id, node.fen, moves.reverse(), opponentStarts, practice.name);
        return task ? [{ id: leaf.id, number: leaf.lineNumber, task }] : [];
    }).sort((a, b) => (a.number ?? Infinity) - (b.number ?? Infinity));
}

export async function listContestOpeningLines(practiceId: string): Promise<OpeningLineOption[]> {
    await requireContestHost();
    if (typeof practiceId !== "string" || !practiceId || practiceId.length > 100) return [];
    return (await loadContestOpeningLines(practiceId)).map(({ id, number, task }) => {
        const board = new Chess(task.fen);
        const moves = task.moves.map(move => applyUci(board, move).san).join(" ");
        return { id, number, moves };
    });
}

async function sectionPool(section: ContestSection, settings: ContestSettingsInput): Promise<ActivityTask[]> {
    if (section.kind === "puzzle") {
        const tags = section.tags ?? (section.topic ? [section.topic] : []);
        const filter = puzzleFilter({ ...settings, tags });
        const rows = await prisma.$queryRaw<{ id: string; fen: string; solution: string; name: string; rating: number }[]>(Prisma.sql`
            SELECT id, fen, solution, name, rating FROM "Puzzle" ${filter}
            ORDER BY random() LIMIT 60
        `);
        return rows.flatMap(row => boardTask("puzzle", row.id, row.fen, row.solution.trim().split(/\s+/), true, row.name, row.rating) ?? []);
    }
    if (section.kind === "endgame") {
        return Object.entries(ENDGAME_LESSONS).flatMap(([topic, steps]) => {
            // Only tasks with an unambiguous objective: mate in one or promote.
            return steps.filter(step => (step.id === "mate" || step.id === "promote") && (!section.topic || section.topic === step.id)).flatMap(step =>
                boardTask("endgame", topic + ":" + step.id, step.fen, [...step.moves], step.id === "promote" && step.fen.split(" ")[1] === "b") ?? []);
        });
    }
    if (section.kind === "mini") {
        return WORLDS.filter(world => !section.topic || world.id === section.topic).flatMap(world =>
            world.levels.flatMap(level => level.type === "board" ? [{ kind: "mini" as const, id: level.id, level }] : []));
    }
    if (section.kind === "coordinates") {
        const orientation = section.topic === "black" ? "black" : "white";
        const squares = Array.from({ length: 64 }, (_, index) => "abcdefgh"[index % 8] + (1 + Math.floor(index / 8)));
        const tasks: ActivityTask[] = [];
        while (squares.length) {
            const [square] = squares.splice(Math.floor(Math.random() * squares.length), 1);
            tasks.push({ kind: "coordinates", id: orientation + ":" + square, square, orientation });
        }
        return tasks;
    }
    if (section.kind === "solo") {
        return soloPuzzles.filter(puzzle => !section.topic || puzzle.band === section.topic)
            .map(puzzle => ({ kind: "solo", id: puzzle.id, pieces: puzzle.pieces }));
    }
    if (section.kind !== "notation") return [];
    const level = NOTATION_LEVELS.find(level => String(level) === section.topic) ?? 1;
    const pool = new Map<string, ActivityTask>();
    for (let attempt = 0; attempt < section.count * 3 && pool.size < section.count; attempt++) {
        const question = makeNotationQuestion(level);
        const id = question.fen.split(" ").slice(0, 4).join(" ") + ":" + question.san;
        const move = question.from + question.to + (question.promotion ?? "");
        pool.set(id, {
            kind: "notation", id, fen: question.fen, san: question.san, highlight: [question.from, question.to],
            ...(section.direction === "play" ? { move } : {}),
        });
    }
    return [...pool.values()];
}

export async function createActivityContest(input: ContestSettingsInput, sections: ContestSection[]) {
    const user = await requireContestHost();
    const settings = normalizeContestSettings(input);
    if (!Array.isArray(sections) || !sections.length || sections.length > MAX_ACTIVITY_SECTIONS || sections.some(section =>
        !section || !ACTIVITY_KINDS.includes(section.kind) || typeof section.topic !== "string" ||
        section.topic.length > 100 ||
        (section.kind === "opening" && (!section.topic || !validOpeningSelection(section.openingLines))) ||
        (section.tags !== undefined && (!Array.isArray(section.tags) || section.tags.length > 64 ||
            section.tags.some(tag => typeof tag !== "string" || !/^[A-Za-z0-9]{1,40}$/.test(tag))))) || !validContestSectionCounts(sections)) {
        return { ok: false as const, reason: "invalid" as const };
    }
    const pools: ActivityTask[][] = [];
    const openingPools = new Map<string, Awaited<ReturnType<typeof loadContestOpeningLines>>>();
    for (const section of sections) {
        if (section.kind === "quiz") {
            pools.push([]);
            continue;
        }
        if (section.kind !== "opening") {
            pools.push(await sectionPool(section, settings));
            continue;
        }
        let lines = openingPools.get(section.topic);
        if (!lines) {
            lines = await loadContestOpeningLines(section.topic);
            openingPools.set(section.topic, lines);
        }
        pools.push(lines.filter(line => matchesOpeningSelection(line, section.openingLines)).map(line => line.task));
    }
    const makeContest = async (tx: Pick<Prisma.TransactionClient, "puzzleRace">, quizBySection = new Map<number, ActivityTask[]>()) => {
        // Allocate each task once, even when sections overlap or two practices contain the same line.
        const slots = sections.flatMap((section, index) => section.kind === "quiz" ? [] : Array.from({ length: section.count }, () => index));
        const ordinary: ActivityTask[] = [];
        const owners = new Map<string, number>();
        function assign(slot: number, seen: Set<string>): boolean {
            for (const task of pools[slots[slot]]) {
                const key = contestTaskKey(task);
                if (seen.has(key)) continue;
                seen.add(key);
                const owner = owners.get(key);
                if (owner !== undefined && !assign(owner, seen)) continue;
                owners.set(key, slot);
                ordinary[slot] = task;
                return true;
            }
            return false;
        }
        for (let slot = 0; slot < slots.length; slot++) {
            if (!assign(slot, new Set())) return { ok: false as const, reason: "shortage" as const, section: slots[slot] + 1 };
        }
        let next = 0;
        const tasks = sections.flatMap((section, index) => {
            if (section.kind === "quiz") return quizBySection.get(index) ?? [];
            const start = next;
            next += section.count;
            return ordinary.slice(start, next);
        });
        const code = await unusedCode(tx);
        await tx.puzzleRace.create({
            data: {
                code, hostId: user.id, clubId: user.clubId, mode: "CONTEST",
                puzzleIds: tasks.filter(task => task.kind === "puzzle").map(task => task.id),
                durationSec: settings.minutes * 60, tiebreak: settings.tiebreak,
                settings: { minRating: settings.minRating, maxRating: settings.maxRating, activityTasks: tasks as unknown as Prisma.InputJsonArray },
            },
        });
        return { ok: true as const, code };
    };
    if (!sections.some(section => section.kind === "quiz")) return makeContest(prisma);

    const [{ clubQuizHistory, reservedQuizQuestions }, { allocateQuizSections }] = await Promise.all([import("@/lib/visualQuizHistory"), import("@/lib/visualQuizBank")]);
    return prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM "Club" WHERE id = ${user.clubId} FOR UPDATE`;
        const [history, reserved] = await Promise.all([
            clubQuizHistory(tx, user.clubId),
            reservedQuizQuestions(tx, user.clubId),
        ]);
        const quiz = sections.flatMap((section, index) => {
            const config = contestQuizSection(section);
            return config ? [{ index, config }] : [];
        });
        const result = allocateQuizSections(quiz.map(item => item.config), history, reserved, true);
        if (!result.ok) return { ok: false as const, reason: "quizShortage" as const, section: quiz[result.index].index + 1, available: result.available };
        const quizBySection = new Map(quiz.map(({ index }, position) => [index, result.allocated[position].map(({ id, level, ...question }) => ({ kind: "quiz" as const, id, level, question }))]));
        return makeContest(tx, quizBySection);
    });
}

export async function submitActivityAnswer(raceId: string, index: number, revision: number, answer: string) {
    const user = (await auth())?.user;
    if (!user?.id || typeof raceId !== "string" || typeof answer !== "string" || !answer.trim() || answer.length > 40 ||
        !Number.isInteger(index) || !Number.isInteger(revision)) return null;
    const userId = user.id;
    const race = await prisma.puzzleRace.findUnique({
        where: { id: raceId },
        select: { mode: true, clubId: true, startsAt: true, endsAt: true, entries: { where: { userId }, select: { userId: true } } },
    });
    const now = new Date();
    if (!race || race.mode !== "CONTEST" || !race.clubId || !race.entries.length ||
        !(user.clubs ?? []).some(club => club.id === race.clubId) || !race.startsAt || !race.endsAt ||
        now < race.startsAt || now.getTime() > race.endsAt.getTime() + LATE_GRACE_MS) return null;
    const tasks = await getRaceActivityTasks(raceId);
    const task = tasks?.[index];
    if (!task) return null;
    if (task.kind === "quiz") {
        const { markContestQuizGiven } = await import("@/lib/visualQuizHistory");
        await markContestQuizGiven(userId, raceId, (tasks ?? []).filter(task => task.kind === "quiz").map(task => task.id));
    }
    return prisma.$transaction(async tx => {
        const key = { raceId_userId_index: { raceId, userId, index } };
        await tx.contestPuzzleResult.createMany({
            data: { raceId, userId, index, puzzleId: task.id },
            skipDuplicates: true,
        });
        const row = await tx.contestPuzzleResult.findUniqueOrThrow({ where: key });
        const state = (result: "stale" | "invalid" | "progress" | "wrong" | "solved", path: string[], version: number, mistakes: number, solved: boolean) =>
            ({ result, revision: version, mistakes, solved, position: solved ? null : taskPosition(task, path) });
        if (row.solvedAt || row.revision !== revision) return state("stale", row.progress, row.revision, row.mistakes, !!row.solvedAt);
        const outcome = gradeTask(task, row.progress, answer);
        if (!outcome) return state("invalid", row.progress, row.revision, row.mistakes, false);
        const wrong = outcome.result === "wrong";
        const solved = outcome.result === "solved";
        const mistakes = row.mistakes + Number(wrong);
        const updated = await tx.contestPuzzleResult.updateMany({
            where: { raceId, userId, index, revision, solvedAt: null },
            data: { progress: outcome.path, revision: { increment: 1 }, mistakes, solvedAt: solved ? now : null },
        });
        if (updated.count !== 1) {
            const latest = await tx.contestPuzzleResult.findUniqueOrThrow({ where: key });
            return state("stale", latest.progress, latest.revision, latest.mistakes, !!latest.solvedAt);
        }
        if (outcome.result === "wrong" && outcome.review) {
            await tx.contestMistake.create({ data: { raceId, userId, index, puzzleId: task.id, attempt: mistakes, ...outcome.review } });
        }
        if (wrong || solved) {
            const clean = solved && mistakes === 0;
            await tx.puzzleRaceEntry.update({
                where: { raceId_userId: { raceId, userId } },
                data: { tries: { increment: 1 }, solved: { increment: Number(solved) }, score: { increment: Number(clean) } },
            });
            if (clean) await tx.puzzleRaceEntry.updateMany({
                where: { raceId, userId, OR: [{ lastCleanAt: null }, { lastCleanAt: { lt: now } }] },
                data: { lastCleanAt: now },
            });
        }
        return state(outcome.result, outcome.path, revision + 1, mistakes, solved);
    });
}

export type ContestEvent =
    | { index: number; result: "mistake"; ply: number; fen: string; played: string; expected: string }
    | { index: number; result: "solved" };

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

// Records one wrong move or one solve. Returns false when it does not count (time up, already solved …).
export async function submitContestEvent(code: string, event: ContestEvent): Promise<boolean> {
    const session = await auth();
    const user = session?.user;
    if (!user?.id) return false;
    const userId = user.id;
    const race = await findRace(String(code).trim());
    if (!race || race.mode !== "CONTEST" || activityTasks(race.settings) || !race.startsAt || !race.endsAt) return false;
    if (!race.clubId || !(user.clubs ?? []).some(club => club.id === race.clubId)) return false;
    const now = new Date();
    if (now < race.startsAt || now.getTime() > race.endsAt.getTime() + LATE_GRACE_MS) return false;
    if (!race.entries.some(entry => entry.userId === userId)) return false;
    const index = event?.index;
    if (!Number.isInteger(index) || index < 0 || index >= race.puzzleIds.length) return false;
    const puzzleId = race.puzzleIds[index];
    if (event.result === "mistake") {
        if (!UCI.test(event.played) || !UCI.test(event.expected) || typeof event.fen !== "string" || event.fen.length > 120) return false;
        if (!Number.isInteger(event.ply) || event.ply < 0 || event.ply > 60) return false;
    } else if (event.result !== "solved") {
        return false;
    }

    return prisma.$transaction(async tx => {
        const key = { raceId_userId_index: { raceId: race.id, userId, index } };
        const current = await tx.contestPuzzleResult.upsert({
            where: key,
            create: { raceId: race.id, userId, index, puzzleId },
            update: {},
        });
        if (current.solvedAt) return false;
        if (event.result === "mistake") {
            const updated = await tx.contestPuzzleResult.update({ where: key, data: { mistakes: { increment: 1 } } });
            await tx.contestMistake.create({
                data: {
                    raceId: race.id, userId, index, puzzleId, attempt: updated.mistakes,
                    ply: event.ply, fen: event.fen, played: event.played, expected: event.expected,
                },
            });
            await tx.puzzleRaceEntry.update({ where: { raceId_userId: { raceId: race.id, userId } }, data: { tries: { increment: 1 } } });
            return true;
        }
        const updated = await tx.contestPuzzleResult.updateMany({
            where: { raceId: race.id, userId, index, solvedAt: null },
            data: { solvedAt: now },
        });
        if (updated.count !== 1) return false;
        const clean = current.mistakes === 0;
        await tx.puzzleRaceEntry.update({
            where: { raceId_userId: { raceId: race.id, userId } },
            data: {
                tries: { increment: 1 },
                solved: { increment: 1 },
                ...(clean ? { score: { increment: 1 }, lastCleanAt: now } : {}),
            },
        });
        return true;
    });
}

// Ends a running contest now (e.g. everyone has finished early).
export async function finishContest(code: string) {
    const user = await requireContestHost();
    const race = await findRace(String(code).trim());
    if (!race || race.mode !== "CONTEST" || race.hostId !== user.id || race.clubId !== user.clubId) throw new Error("Only the host can finish the contest");
    if (racePhase(race, new Date()) !== "running") return;
    await prisma.puzzleRace.update({ where: { id: race.id }, data: { endsAt: new Date() } });
}

export interface ContestSummary {
    id: string;
    code: string;
    createdAt: string;
    puzzleCount: number;
    contestants: number;
    finished: boolean;
    kind: ReturnType<typeof contestKind>;
}

// The coach's latest contests in their active club, newest first, for reopening results.
export async function listMyContests(): Promise<ContestSummary[]> {
    const user = await requireContestHost();
    const rows = await prisma.puzzleRace.findMany({
        where: { hostId: user.id, clubId: user.clubId, mode: "CONTEST" },
        orderBy: { createdAt: "desc" },
        take: 15,
        select: { id: true, code: true, createdAt: true, puzzleIds: true, settings: true, startsAt: true, endsAt: true, _count: { select: { entries: true } } },
    });
    const now = new Date();
    return rows.map(row => ({
        id: row.id,
        code: row.code,
        createdAt: row.createdAt.toISOString(),
        puzzleCount: activityTasks(row.settings)?.length ?? row.puzzleIds.length,
        kind: contestKind(activityTasks(row.settings)),
        contestants: row._count.entries,
        finished: racePhase(row, now) === "finished",
    }));
}

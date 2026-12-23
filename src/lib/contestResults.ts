import { activityTasks, contestKind, type ActivityKind } from "@/lib/activityContest";
import type { QuizQuestion } from "@/lib/visualQuiz";
import { prisma } from "@/lib/db";
import { getViewer } from "@/lib/clubAccess";
import { describeMove } from "@/lib/attemptMoves";
import { contestPlaces, puzzleTries, rankContestants, type ContestTiebreak } from "@/lib/puzzleContest";
import { racePhase } from "@/lib/puzzleRace";
import { PARENTS_CLUB_ID } from "@/lib/accountRoles";

export interface ContestResultCell {
    mistakes: number;
    solved: boolean;
    tries: number;
}

export interface ContestResultRow {
    userId: string;
    name: string;
    place: number;
    clean: number;
    solved: number;
    tries: number;
    lastCleanMs: number | null;
    cells: (ContestResultCell | null)[]; // null = never tried
}

export interface ContestResultMistake {
    id: string;
    userId: string;
    student: string;
    index: number;
    attempt: number;
    ply: number;
    fen: string;
    played: string;
    expected: string;
    playedSan: string;
    expectedSan: string;
    at: string;
}

export interface ContestResults {
    id: string;
    code: string;
    createdAt: string;
    startsAt: string | null;
    finished: boolean;
    durationSec: number;
    tiebreak: ContestTiebreak;
    kind: ReturnType<typeof contestKind>;
    tasks: { index: number; kind: ActivityKind; name?: string }[];
    quiz: { index: number; question: QuizQuestion }[];
    settings: { minRating?: number; maxRating?: number; tags?: string[] };
    puzzles: { index: number; id: string; name: string; fen: string; solution: string; rating: number | null; startsWithOpponent?: boolean; kind?: ActivityKind }[];
    rows: ContestResultRow[];
    mistakes: ContestResultMistake[];
}

// Everything a coach of the contest's club needs to review it. Null when the viewer may not see it.
export async function loadContestResults(id: string): Promise<ContestResults | null> {
    const viewer = await getViewer();
    if (!viewer || viewer.role === "STUDENT") return null;
    const race = await prisma.puzzleRace.findUnique({
        where: { id },
        include: {
            entries: { include: { user: { select: { name: true } } } },
            contestPuzzles: true,
            contestMistakes: { orderBy: { createdAt: "asc" } },
        },
    });
    if (!race || race.mode !== "CONTEST" || !race.clubId || !viewer.clubIds.includes(race.clubId)) return null;
    if (viewer.role === "PARENT" && (race.clubId !== PARENTS_CLUB_ID || race.hostId !== viewer.id || racePhase(race, new Date()) !== "finished")) return null;

    const activities = activityTasks(race.settings);
    const puzzleRows = activities ? [] : await prisma.puzzle.findMany({
        where: { id: { in: race.puzzleIds } }, select: { id: true, name: true, fen: true, solution: true, rating: true },
    });
    const byId = new Map(puzzleRows.map(row => [row.id, row]));
    const tasks = activities
        ? activities.map((task, index) => ({ index, kind: task.kind, name: "name" in task ? task.name : undefined }))
        : race.puzzleIds.map((id, index) => ({ index, kind: "puzzle" as const, name: byId.get(id)?.name }));
    const puzzles: ContestResults["puzzles"] = activities
        ? activities.flatMap<ContestResults["puzzles"][number]>((task, index) => {
            if ("moves" in task) return [{
                index, id: task.id, name: task.name ?? "", fen: task.fen, solution: task.moves.join(" "),
                rating: task.rating ?? null, kind: task.kind, startsWithOpponent: false,
            }];
            if (task.kind === "notation" && task.move) return [{
                index, id: task.id, name: task.san, fen: task.fen, solution: task.move,
                rating: null, kind: task.kind, startsWithOpponent: false,
            }];
            return [];
        })
        : race.puzzleIds.flatMap((puzzleId, index) => {
            const row = byId.get(puzzleId);
            return row ? [{ index, ...row, startsWithOpponent: true }] : [];
        });
    const names = new Map(race.entries.map(entry => [entry.userId, entry.user.name ?? "?"]));
    const tiebreak = race.tiebreak ?? "TIME";

    const ranked = rankContestants(race.entries.map(entry => ({
        userId: entry.userId,
        name: entry.user.name ?? "?",
        clean: entry.score,
        solved: entry.solved,
        tries: entry.tries,
        lastCleanMs: entry.lastCleanAt && race.startsAt ? entry.lastCleanAt.getTime() - race.startsAt.getTime() : null,
    })), tiebreak);
    const places = contestPlaces(ranked, tiebreak);
    const rows: ContestResultRow[] = ranked.map((racer, position) => {
        const cells: (ContestResultCell | null)[] = tasks.map(() => null);
        for (const result of race.contestPuzzles) {
            if (result.userId !== racer.userId || result.index >= cells.length) continue;
            const state = { mistakes: result.mistakes, solved: result.solvedAt !== null };
            cells[result.index] = { ...state, tries: puzzleTries(state) };
        }
        return { ...racer, place: places[position], cells };
    });

    const mistakes = race.contestMistakes.map(mistake => ({
        id: mistake.id,
        userId: mistake.userId,
        student: names.get(mistake.userId) ?? "?",
        index: mistake.index,
        attempt: mistake.attempt,
        ply: mistake.ply,
        fen: mistake.fen,
        played: mistake.played,
        expected: mistake.expected,
        playedSan: describeMove(mistake.fen, mistake.played)?.san ?? mistake.played,
        expectedSan: describeMove(mistake.fen, mistake.expected)?.san ?? mistake.expected,
        at: mistake.createdAt.toISOString(),
    }));

    const finished = racePhase(race, new Date()) === "finished";
    return {
        id: race.id,
        code: race.code,
        createdAt: race.createdAt.toISOString(),
        startsAt: race.startsAt?.toISOString() ?? null,
        finished,
        durationSec: race.durationSec,
        tiebreak,
        settings: (race.settings ?? {}) as ContestResults["settings"],
        kind: contestKind(activities),
        tasks,
        quiz: finished ? (activities ?? []).flatMap((task, index) => task.kind === "quiz" ? [{ index, question: task.question }] : []) : [],
        puzzles,
        rows,
        mistakes,
    };
}

const csvCell = (value: unknown) => {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\n\r;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
export const toCsv = (rows: unknown[][]) => "﻿" + rows.map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";

import { BOTS, botKey } from "./bots";
import { ENDGAMES } from "./endgameTraining";
import { WORLDS, worldTier } from "./miniGames";

// The "Continue" path on the dashboard: today's tasks in order, then the child's level, then a game.
export type ContinueStop = { done: boolean } & (
    | { kind: "homework"; id: string }
    | { kind: "puzzleReview" }
    | { kind: "review"; practiceId: string; name: string }
    | { kind: "newLine"; practiceId: string; name: string }
    | { kind: "puzzles"; tag: string | null; left: number }
    | { kind: "level"; levelId: string }
    | { kind: "bot"; botId: string }
    | { kind: "game"; worldId: string }
    | { kind: "endgame" });

export interface Adventures { levelId: string | null; botId: string | null; worldId: string | null; endgames: boolean }

export interface ContinueMission {
    homework: { id: string; complete: boolean; dueOn: string }[];
    puzzleReview: { target: number; done: number };
    review: { practiceId: string; practiceName: string; lineIds: string[]; doneIds: string[] }[];
    reviewTotal: number;
    newLine: { practiceId: string; practiceName: string; done: boolean } | null;
    puzzles: { tag: string | null; target: number; done: number };
}

// `best` holds the child's best score for every bot, mini-game and endgame played so far.
export function nextAdventures(levelId: string | null, best: Record<string, number>): Adventures {
    return {
        levelId,
        // Bots open one after another, so the first one not beaten yet is always open.
        botId: BOTS.find(bot => !(best[botKey(bot.id)] >= 1))?.id ?? null,
        worldId: (WORLDS.find(world => !worldTier(world, best)) ?? WORLDS.find(world => worldTier(world, best) !== "gold"))?.id ?? null,
        endgames: ENDGAMES.some(endgame => !(best[`endgame:${endgame.id}`] >= 3)),
    };
}

export function buildContinuePath(mission: ContinueMission | null, adventures: Adventures | null) {
    const stops: ContinueStop[] = [];
    if (mission) {
        const homework = [...mission.homework].sort((a, b) => Number(a.complete) - Number(b.complete) || a.dueOn.localeCompare(b.dueOn))[0];
        if (homework) stops.push({ kind: "homework", id: homework.id, done: homework.complete });
        if (mission.puzzleReview.target > 0) stops.push({ kind: "puzzleReview", done: mission.puzzleReview.done >= mission.puzzleReview.target });
        if (mission.reviewTotal > 0) {
            const waiting = mission.review.find(group => group.doneIds.length < group.lineIds.length);
            const group = waiting ?? mission.review[0];
            stops.push({ kind: "review", practiceId: group.practiceId, name: group.practiceName, done: !waiting });
        }
        if (mission.newLine) stops.push({ kind: "newLine", practiceId: mission.newLine.practiceId, name: mission.newLine.practiceName, done: mission.newLine.done });
        stops.push({ kind: "puzzles", tag: mission.puzzles.tag, left: mission.puzzles.target - mission.puzzles.done, done: mission.puzzles.done >= mission.puzzles.target });
    }
    if (adventures?.levelId) stops.push({ kind: "level", levelId: adventures.levelId, done: false });
    const games: ContinueStop[] = [
        ...(adventures?.botId ? [{ kind: "bot", botId: adventures.botId, done: false } as const] : []),
        ...(adventures?.worldId ? [{ kind: "game", worldId: adventures.worldId, done: false } as const] : []),
        ...(adventures?.endgames ? [{ kind: "endgame", done: false } as const] : []),
    ];
    if (games.length) stops.push(games[0]);
    const current = stops.findIndex(stop => !stop.done);
    return { stops, current, others: games.filter(game => game !== stops[current]).slice(0, 2) };
}

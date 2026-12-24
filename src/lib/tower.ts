// The Lamya's tower: a climb where chess tasks beat the monsters. This file holds the whole game as one pure
// reducer, so the rules can be tested without a page. Steps that follow by themselves (a hit, the monster's
// answer) wait in `next`; the page only sends them on after their time.

import { Chess } from "chess.js";
import { isSolved, isStuck, parsePieces, playSoloMove, soloMoves, solveSolo, type SoloPiece } from "@/lib/soloChess";
import type { SoundName } from "@/lib/sounds";
import { TOWER_OPENINGS, findTowerOpening, type TowerText } from "@/lib/towerOpenings";

// ----- The tower -----

// x is the place across the tower in percent; next lists the rooms one floor up.
export const ROOMS = {
    a: { floor: 1, x: 50, next: ["b1", "b2", "b3"] },
    b1: { floor: 2, x: 22, next: ["c1"] }, b2: { floor: 2, x: 50, next: ["c1", "c2"] }, b3: { floor: 2, x: 78, next: ["c2"] },
    c1: { floor: 3, x: 35, next: ["d1", "d2"] }, c2: { floor: 3, x: 65, next: ["d2", "d3"] },
    d1: { floor: 4, x: 22, next: ["e1"] }, d2: { floor: 4, x: 50, next: ["e1", "e2"] }, d3: { floor: 4, x: 78, next: ["e2"] },
    e1: { floor: 5, x: 35, next: ["f1", "f2"] }, e2: { floor: 5, x: 65, next: ["f2", "f3"] },
    f1: { floor: 6, x: 22, next: ["g"] }, f2: { floor: 6, x: 50, next: ["g"] }, f3: { floor: 6, x: 78, next: ["g"] },
    g: { floor: 7, x: 50, next: ["h"] }, h: { floor: 8, x: 50, next: [] },
} as const satisfies Record<string, { floor: number; x: number; next: readonly string[] }>;
export type RoomId = keyof typeof ROOMS;
export const ROOM_IDS = Object.keys(ROOMS) as RoomId[];
export const TOP_ROOM: RoomId = "h";
export const nextRooms = (room: RoomId): readonly RoomId[] => ROOMS[room].next;

export type TaskType = "puzzle" | "streak" | "solo" | "opening" | "quiz" | "find";
export const TASK_TYPES: TaskType[] = ["puzzle", "streak", "solo", "opening", "quiz", "find"];
type Strength = Exclude<TaskType, "streak">;
export const COUNTED: Strength[] = ["puzzle", "solo", "opening", "quiz", "find"];
type Head = "puzzle" | "solo" | "opening";
export const HEADS: Head[] = ["puzzle", "solo", "opening"];

export type Trick = "turn" | "haste" | "cover";
export type MonsterId = "talasam" | "torbalan" | "karakondzhul" | "giant" | "samodiva" | "varkolak" | "hala" | "lamya";
// `trick` is always there from level 3 up; `late` only on the last level, where every monster has a trick.
export const MONSTERS: Record<MonsterId, { weak: Strength | ""; hp: number; plan: number[]; trick?: Trick; late: Trick | "" }> = {
    talasam: { weak: "puzzle", hp: 9, plan: [1, 2, 2], late: "cover" },
    torbalan: { weak: "solo", hp: 9, plan: [2, 1, 3], late: "cover" },
    karakondzhul: { weak: "opening", hp: 9, plan: [1, 3, 2], late: "turn" },
    giant: { weak: "quiz", hp: 14, plan: [2, 4, 2], late: "haste" },
    samodiva: { weak: "opening", hp: 10, plan: [2, 2, 3], trick: "turn", late: "" },
    varkolak: { weak: "puzzle", hp: 10, plan: [2, 3, 2], trick: "haste", late: "" },
    hala: { weak: "solo", hp: 12, plan: [2, 3, 3], trick: "cover", late: "" },
    lamya: { weak: "", hp: 18, plan: [2, 3, 4], late: "cover" },
};

export type QuietRoom = "start" | "owl" | "fire" | "book" | "chest";
export type RoomKind = QuietRoom | MonsterId;
const QUIET: Partial<Record<RoomId, QuietRoom>> = { a: "start", b3: "owl", d1: "fire", d2: "book", f1: "chest", f3: "owl", g: "fire" };
type FightRoom = "b1" | "b2" | "c1" | "c2" | "d3" | "e1" | "e2" | "f2" | "h";
type TowerId = "easy" | "low" | "mid" | "top";
const TOWERS: Record<TowerId, Record<FightRoom, MonsterId>> = {
    easy: { b1: "talasam", b2: "torbalan", c1: "karakondzhul", c2: "talasam", d3: "torbalan", e1: "giant", e2: "karakondzhul", f2: "torbalan", h: "lamya" },
    low: { b1: "talasam", b2: "samodiva", c1: "varkolak", c2: "torbalan", d3: "karakondzhul", e1: "hala", e2: "samodiva", f2: "varkolak", h: "giant" },
    mid: { b1: "varkolak", b2: "torbalan", c1: "samodiva", c2: "talasam", d3: "varkolak", e1: "giant", e2: "samodiva", f2: "karakondzhul", h: "hala" },
    top: { b1: "samodiva", b2: "hala", c1: "torbalan", c2: "varkolak", d3: "samodiva", e1: "giant", e2: "varkolak", f2: "hala", h: "lamya" },
};
export const isMonster = (kind: RoomKind): kind is MonsterId => Object.hasOwn(MONSTERS, kind);

// ----- The levels -----

export type PieceName = "pawn" | "knight" | "bishop" | "rook" | "queen" | "king";
export interface TowerLevel {
    who: PieceName;
    towers: TowerId[];
    tough: number; // How much stronger the monsters are
    extraHit: number;
    power: Record<Strength, number>; // A hit, a hit for each right quiz answer, or a shield for the squares
    clock: Partial<Record<Strength, number>>; // Seconds; no entry means no clock
    help: "all" | "idea" | "heart"; // Opening lines: told, hinted or by heart
    squares: number;
    mistakesHurt?: boolean;
    noHints?: boolean;
    restart?: boolean; // Falling starts this tower from the ground floor
    allTricks?: boolean;
}
export const TOWER_LEVELS: TowerLevel[] = [
    { who: "pawn", towers: ["easy"], tough: 1, extraHit: 0, power: { puzzle: 3, solo: 3, opening: 3, quiz: 1, find: 4 }, clock: {}, help: "all", squares: 3 },
    { who: "knight", towers: ["easy"], tough: 1.2, extraHit: 0, power: { puzzle: 4, solo: 4, opening: 4, quiz: 1, find: 4 }, clock: { solo: 90, find: 40 }, help: "idea", squares: 3 },
    { who: "bishop", towers: ["low", "top"], tough: 1.3, extraHit: 0, power: { puzzle: 5, solo: 4, opening: 4, quiz: 2, find: 4 }, clock: { puzzle: 120, solo: 90, opening: 75, quiz: 60, find: 40 }, help: "idea", squares: 4 },
    { who: "rook", towers: ["low", "top"], tough: 1.4, extraHit: 1, power: { puzzle: 6, solo: 5, opening: 4, quiz: 2, find: 5 }, clock: { puzzle: 150, solo: 90, opening: 60, quiz: 50, find: 30 }, help: "heart", squares: 4, mistakesHurt: true },
    { who: "queen", towers: ["low", "mid", "top"], tough: 1.5, extraHit: 1, power: { puzzle: 6, solo: 6, opening: 5, quiz: 2, find: 5 }, clock: { puzzle: 150, solo: 75, opening: 50, quiz: 45, find: 30 }, help: "heart", squares: 5, mistakesHurt: true, noHints: true },
    { who: "king", towers: ["low", "mid", "top"], tough: 1.6, extraHit: 2, power: { puzzle: 7, solo: 6, opening: 5, quiz: 3, find: 6 }, clock: { puzzle: 180, solo: 75, opening: 45, quiz: 40, find: 25 }, help: "heart", squares: 5, mistakesHurt: true, noHints: true, restart: true, allTricks: true },
];
export const towerKey = (level: number) => `tower:${level + 1}`;
// Every level covers 300 rating points of puzzles: 400-700, 700-1000 and so on.
export const LEVEL_POINTS = 300;
export const levelStart = (level: number) => 400 + LEVEL_POINTS * level;
// The first puzzles of a climb should feel easy, as in the puzzle streak.
export const suitableLevel = (rating: number | null | undefined) =>
    Math.min(TOWER_LEVELS.length - 1, Math.max(0, Math.floor(((rating ?? 700) - 300 - 400) / LEVEL_POINTS + 0.5)));

export const MAX_HEARTS = 10;
export const STREAK_MAX = 5;
export const COVER_AFTER = 10; // Seconds until the clouds hide the pieces
const REST_HEARTS = 4, PRIZE_HEARTS = 3, CLIMB_HEARTS = 5;

export type HelperId = "knight" | "rook" | "bishop" | "king";
export const HELPERS: Record<HelperId, { adds: Strength; amount: number }> = {
    knight: { adds: "puzzle", amount: 1 }, rook: { adds: "solo", amount: 1 }, bishop: { adds: "opening", amount: 1 }, king: { adds: "find", amount: 2 },
};
const HELPER_IDS = Object.keys(HELPERS) as HelperId[];

// ----- What the climb is made of -----

export interface TowerPuzzle { id: string; fen: string; moves: string[]; rating: number; kind: string; mate: boolean }
export interface TowerAsk { fen: string; prompt: TowerText; choices: readonly TowerText[]; correct: number; explanation: TowerText }
export interface TowerRiddle { from: TowerText; prompt: TowerText; options: readonly TowerText[]; correct: number; explanation: TowerText }
export interface TowerKit { puzzles: TowerPuzzle[]; asks: TowerAsk[]; riddles: TowerRiddle[]; solos: string[][]; squares: string[][] }

// Words the page translates: a key under "Tower" and the values to put in it.
export interface Line { key: string; values?: Record<string, string | number> }
const line = (key: string, values?: Line["values"]): Line => ({ key, values });

interface TaskBase {
    trick: Trick | "";
    limit: number;
    left: number;
    age: number; // Seconds on the clock so far
    slips: number;
    help: number; // 1 lights the piece, 2 its square too
    wrong: string;
    done: boolean;
    lost: boolean;
    note: Line | null;
    waits: boolean; // The clock starts with the first touch
}
export interface MoveTask extends TaskBase { fen: string; moves: string[]; at: number; last: string[]; side: "w" | "b" }
export interface PuzzleTask extends MoveTask { type: "puzzle"; puzzle: TowerPuzzle }
export interface StreakTask extends MoveTask { type: "streak"; puzzle: TowerPuzzle; count: number; skips: number; between: boolean }
export interface OpeningTask extends MoveTask { type: "opening"; opening: string; line: number; study: boolean }
export interface SoloTask extends TaskBase { type: "solo"; pieces: string[]; men: SoloPiece[] }
export interface QuizTask extends TaskBase { type: "quiz"; asks: TowerAsk[]; step: number; picked: number | null; right: number }
export interface FindTask extends TaskBase { type: "find"; squares: string[]; step: number }
export type TowerTask = PuzzleTask | StreakTask | OpeningTask | SoloTask | QuizTask | FindTask;

export interface Foe { kind: MonsterId; hp: number; max: number; head: number; turn: number; heads: Record<Head, number>; loss: number }

export type TowerScreen = "map" | "fight" | "prize" | "chest" | "fire" | "owl" | "book" | "tired" | "above" | "win";

export interface TowerState {
    kit: TowerKit;
    screen: TowerScreen;
    level: number;
    act: number;
    room: RoomId;
    path: RoomId[];
    hearts: number;
    shield: number;
    startShield: number; // Every fight begins with this shield
    trained: number; // Added to every hit
    helpers: HelperId[];
    foe: Foe | null;
    rests: TaskType | "";
    task: TowerTask | null;
    lastRating: number;
    done: Record<Strength, number>;
    fought: number; // Tasks solved in this fight
    streakBest: number;
    topRating: number;
    learned: string[];
    openings: number; // Opening cards played so far: each one takes the next line
    fell: number;
    owl: { step: number; picked: number | null; right: number };
    book: { opening: string | null; line: number; phase: "pick" | "play" | "good" | "bad" };
    effect: "" | "hit" | "bite" | "block" | "guard";
    pain: number;
    say: Line;
    cue: SoundName | null;
    beat: number; // Changes with every cue, so the same sound can play twice
    next: { ms: number; action: TowerAction } | null;
}

export type TowerAction =
    | { type: "puzzles"; puzzles: TowerPuzzle[] }
    | { type: "enter"; room: RoomId } | { type: "toMap" }
    | { type: "play"; task: TaskType } | { type: "tick" }
    | { type: "move"; from: string; to: string } | { type: "square"; square: string } | { type: "touch" } | { type: "hint" }
    | { type: "another" } | { type: "skip" } | { type: "cash" }
    | { type: "answer"; choice: number } | { type: "nextAsk" }
    | { type: "openBook"; opening: string } | { type: "nextLine" } | { type: "leaveBook" }
    | { type: "reply"; choice: number } | { type: "nextRiddle" }
    | { type: "invite"; helper: HelperId } | { type: "takeHearts" } | { type: "rest" } | { type: "train" }
    | { type: "climb" } | { type: "retry" }
    // These follow by themselves.
    | { type: "respond" } | { type: "hit" } | { type: "bite" } | { type: "turn" } | { type: "beaten" };

// ----- Numbers shown on the page -----

export const levelOf = (state: Pick<TowerState, "level">) => TOWER_LEVELS[state.level];
export function roomKind(level: number, act: number, room: RoomId): RoomKind {
    return QUIET[room] ?? TOWERS[TOWER_LEVELS[level].towers[act]][room as FightRoom];
}
export const kindOf = (state: Pick<TowerState, "level" | "act">, room: RoomId) => roomKind(state.level, state.act, room);
export function trickOf(level: number, kind: MonsterId): Trick | "" {
    if (level < 2) return "";
    return MONSTERS[kind].trick ?? (TOWER_LEVELS[level].allTricks ? MONSTERS[kind].late : "");
}
const slot = (type: TaskType): Strength => type === "streak" ? "puzzle" : type;
const bonus = (state: TowerState, type: Strength) => state.helpers.reduce((sum, id) => sum + (HELPERS[id].adds === type ? HELPERS[id].amount : 0), 0);
export const strengthOf = (state: TowerState, type: Strength) => levelOf(state).power[type] + bonus(state, type) + (type === "find" ? 0 : state.trained);
// Every puzzle in a row adds more than the one before.
export const streakHit = (state: TowerState, count: number) => count
    ? count * Math.ceil((levelOf(state).power.puzzle + bonus(state, "puzzle")) / 2) + count * (count - 1) / 2 + state.trained : 0;
export const quizHit = (state: TowerState, right: number) => right
    ? right * levelOf(state).power.quiz + (right === 3 ? 1 : 0) + state.trained : 0;
export function worth(state: TowerState, task: TowerTask): number {
    if (task.type === "streak") return Math.ceil(streakHit(state, task.count) / (task.lost ? 2 : 1));
    if (task.type === "quiz") return quizHit(state, task.right);
    return Math.max(1, strengthOf(state, task.type) - task.slips);
}
export function weakTo(foe: Foe, type: TaskType): boolean {
    if (type === "find") return false;
    if (foe.kind === "lamya") return type !== "quiz" && type !== "streak" && foe.heads[type] > 0;
    return MONSTERS[foe.kind].weak === type;
}
export const plannedHit = (state: TowerState, foe: Foe) => MONSTERS[foe.kind].plan[foe.turn % MONSTERS[foe.kind].plan.length] + levelOf(state).extraHit;
export const taskSeconds = (level: number, type: TaskType, trick: Trick | "") =>
    Math.round((TOWER_LEVELS[level].clock[slot(type)] ?? 0) * (trick === "haste" ? 0.5 : 1));
export const covered = (task: TowerTask) => task.trick === "cover" && task.age >= COVER_AFTER && !task.done;
export const doneTasks = (done: TowerState["done"]) => COUNTED.reduce((sum, type) => sum + done[type], 0);
export const isLastTower = (level: number, act: number) => act + 1 >= TOWER_LEVELS[level].towers.length;
// True while the clock of the task runs.
export const ticking = ({ task }: TowerState) => !!task && task.limit > 0 && !task.waits && !task.done && !(task.type === "quiz" && task.picked !== null);

function meet(level: number, kind: MonsterId, top: boolean): Foe {
    const { tough } = TOWER_LEVELS[level], head = Math.round(6 * tough), boss = kind === "lamya";
    const max = boss ? head * HEADS.length : Math.round(MONSTERS[kind].hp * tough * (top ? 1.3 : 1));
    return { kind, hp: max, max, head, turn: 0, loss: 0, heads: boss ? { puzzle: head, solo: head, opening: head } : { puzzle: 0, solo: 0, opening: 0 } };
}

function strike(foe: Foe, type: TaskType, strength: number): Foe {
    const loss = strength * (weakTo(foe, type) ? 2 : 1);
    if (foe.kind !== "lamya") return { ...foe, hp: Math.max(0, foe.hp - loss), loss };
    // A task tires its own head first. Other tasks reach the first head that is still awake.
    const own = HEADS.find(head => head === slot(type) && foe.heads[head] > 0) ?? HEADS.find(head => foe.heads[head] > 0) ?? "puzzle";
    const heads = { ...foe.heads, [own]: Math.max(0, foe.heads[own] - loss) };
    return { ...foe, heads, loss, hp: HEADS.reduce((sum, head) => sum + heads[head], 0) };
}

// ----- Tasks -----

const uci = (move: { from: string; to: string; promotion?: string }) => move.from + move.to + (move.promotion ?? "");
// The moves of an opening line, with the moves of both sides.
export function lineMoves(san: string): string[] {
    const game = new Chess();
    return san.split(" ").map(move => uci(game.move(move)));
}

// Opening cards: the first three moves on level 1, then whole lines; from level 4 also with Black.
export function openingCards(level: number): { opening: string; line: number; moves: number }[] {
    const white = TOWER_OPENINGS.filter(opening => opening.side === "w"), black = level > 2 ? TOWER_OPENINGS.filter(opening => opening.side === "b") : [];
    if (!level) return white.map(opening => ({ opening: opening.id, line: 0, moves: 5 }));
    const mixed = white.flatMap((opening, index) => black[index] ? [black[index], opening] : [opening]);
    return [0, 1, 2].flatMap(number => mixed.map(opening => ({ opening: opening.id, line: number, moves: Infinity })));
}

const blank = (limit: number, trick: Trick | ""): TaskBase =>
    ({ trick, limit, left: limit, age: 0, slips: 0, help: 0, wrong: "", done: false, lost: false, note: null, waits: false });

const START_FEN = new Chess().fen();
const puzzleBoard = (puzzle: TowerPuzzle) => ({
    puzzle, fen: puzzle.fen, moves: puzzle.moves, at: 0, last: [], slips: 0, help: 0, wrong: "", done: false, lost: false, note: null,
    side: new Chess(puzzle.fen).turn() === "w" ? "b" as const : "w" as const,
});
function openingTask(id: string, number: number, moves: number, limit: number, trick: Trick | "", study: boolean): OpeningTask {
    const opening = findTowerOpening(id)!;
    return { ...blank(limit, trick), type: "opening", opening: id, line: number, study, waits: study, fen: START_FEN, moves: lineMoves(opening.lines[number].san).slice(0, moves), at: 0, last: [], side: opening.side };
}
const myTurn = (task: MoveTask) => task.at < task.moves.length && new Chess(task.fen).turn() === task.side;

// Squares the piece on `from` can go to.
export function targets(task: TowerTask, from: string): string[] {
    if (task.done || !from) return [];
    if (task.type === "solo") return soloMoves(task.men, from).map(move => move.to);
    if (task.type === "quiz" || task.type === "find" || !myTurn(task)) return [];
    return [...new Set(new Chess(task.fen).moves({ verbose: true }).filter(move => move.from === from).map(move => move.to))];
}
// The move (or only the square) the task is waiting for.
export function solution(task: TowerTask): { from: string; to: string } {
    if (task.type === "quiz") return { from: "", to: "" };
    if (task.type === "find") return { from: "", to: task.squares[task.step] };
    if (task.type === "solo") return solveSolo(task.men)?.[0] ?? { from: "", to: "" };
    const move = task.moves[task.at] ?? "";
    return { from: move.slice(0, 2), to: move.slice(2, 4) };
}

// The kit's lists turn around, so a long climb never runs out; only puzzles are used once.
const turned = <T,>(list: T[], count: number) => [...list.slice(count), ...list.slice(0, count)];

function makeTask(state: TowerState, type: TaskType, kind: MonsterId): Pick<TowerState, "task" | "kit" | "lastRating" | "openings"> | null {
    const { kit, level } = state, trick = trickOf(level, kind);
    const base = blank(taskSeconds(level, type, trick), trick === "cover" && (type === "find" || type === "quiz") ? "" : trick);
    const keep = { kit, lastRating: state.lastRating, openings: state.openings };
    switch (type) {
        case "puzzle":
        case "streak": {
            const [puzzle, ...puzzles] = kit.puzzles;
            if (!puzzle) return null;
            const board = { ...base, ...puzzleBoard(puzzle) };
            return { ...keep, kit: { ...kit, puzzles }, lastRating: puzzle.rating, task: type === "puzzle" ? { ...board, type } : { ...board, type, count: 0, skips: 1, between: false } };
        }
        case "opening": {
            const cards = openingCards(level), card = cards[state.openings % cards.length];
            return { ...keep, openings: state.openings + 1, task: openingTask(card.opening, card.line, card.moves, base.limit, base.trick, false) };
        }
        case "solo": return { ...keep, kit: { ...kit, solos: turned(kit.solos, 1) }, task: { ...base, type, pieces: kit.solos[0], men: parsePieces(kit.solos[0]) } };
        case "quiz": return { ...keep, kit: { ...kit, asks: turned(kit.asks, 3) }, task: { ...base, type, asks: kit.asks.slice(0, 3), step: 0, picked: null, right: 0 } };
        case "find": return { ...keep, kit: { ...kit, squares: turned(kit.squares, 1) }, task: { ...base, type, squares: kit.squares[0].slice(0, levelOf(state).squares), step: 0 } };
    }
}

// ----- The climb -----

export function newClimb(level: number, kit: TowerKit): TowerState {
    return {
        kit, screen: "map", level, act: 0, room: "a", path: ["a"], hearts: MAX_HEARTS, shield: 0, startShield: 0, trained: 0, helpers: [],
        foe: null, rests: "", task: null, lastRating: 0, done: { puzzle: 0, solo: 0, opening: 0, quiz: 0, find: 0 }, fought: 0, streakBest: 0, topRating: 0,
        learned: [], openings: 0, fell: 0, owl: { step: 0, picked: null, right: 0 }, book: { opening: null, line: 0, phase: "pick" },
        effect: "", pain: 0, say: line("sayStart"), cue: null, beat: 0, next: null,
    };
}

const toMap = (state: TowerState): TowerState => ({ ...state, screen: "map", task: null, foe: null, effect: "", next: null, say: line("sayWhere") });
const heal = (state: TowerState, hearts: number): TowerState => ({ ...state, hearts: Math.min(MAX_HEARTS, state.hearts + hearts) });
const cue = (state: TowerState, sound: SoundName): TowerState => ({ ...state, cue: sound, beat: state.beat + 1 });
const after = (state: TowerState, ms: number, action: TowerAction): TowerState => ({ ...state, next: { ms, action } });
const withTask = (state: TowerState, change: Partial<TaskBase> & Record<string, unknown>): TowerState =>
    ({ ...state, task: { ...state.task, ...change } as TowerTask });
const ended = { wrong: "", done: true } as const;

function fight(state: TowerState, foe: Foe): TowerState {
    return { ...state, screen: "fight", foe, shield: state.startShield, rests: "", task: null, effect: "", next: null, fought: 0, say: line(`hello_${foe.kind}`) };
}

function enter(state: TowerState, room: RoomId): TowerState {
    if (state.screen !== "map") return state;
    if (!nextRooms(state.room).includes(room)) {
        return { ...state, say: line(room === state.room ? "sayHere" : ROOMS[room].floor <= ROOMS[state.room].floor ? "sayNoWayBack" : "sayNoPath") };
    }
    const kind = kindOf(state, room), moved: TowerState = cue({ ...state, room, path: [...state.path, room] }, "hop");
    if (isMonster(kind)) return fight(moved, meet(state.level, kind, room === TOP_ROOM));
    switch (kind) {
        case "chest": return { ...moved, screen: "chest", startShield: state.startShield + 2 };
        case "owl": return { ...moved, screen: "owl", owl: { step: 0, picked: null, right: 0 } };
        case "book": return { ...moved, screen: "book", task: null, book: { opening: null, line: 0, phase: "pick" } };
        default: return { ...moved, screen: "fire" };
    }
}

// The opponent answers on its own a moment after the child's move, and makes the first move of a puzzle.
const awaitReply = (state: TowerState, ms: number): TowerState => {
    const { task } = state;
    return task && "moves" in task && !task.done && task.at < task.moves.length && !myTurn(task) ? after(state, ms, { type: "respond" }) : { ...state, next: null };
};

function play(state: TowerState, type: TaskType): TowerState {
    if (state.next || state.task || state.screen !== "fight" || !state.foe) return state;
    if (state.rests === type) return { ...state, say: line("sayRests") };
    const made = makeTask(state, type, state.foe.kind);
    if (!made) return { ...state, say: line("sayNoPuzzles") };
    return awaitReply({ ...state, ...made, say: line(type === "find" || type === "quiz" || type === "streak" ? `sayTask_${type}` : "sayTask") }, 600);
}

const tired = (state: TowerState): TowerState => ({ ...cue(state, "tryAgain"), hearts: 0, task: null, effect: "", next: null, fell: state.fell + 1, screen: "tired" });

// A wrong try: a weaker hit, a little help and, on the higher levels, a lost heart.
function slip(state: TowerState, note: Line, change: Record<string, unknown> = {}): TowerState {
    const task = state.task!;
    if (task.type === "streak") return breakStreak(state, line("noteStreakWrong"));
    if (task.type === "opening" && task.study) return failLine(state, false);
    const hearts = state.hearts - (levelOf(state).mistakesHurt ? 1 : 0);
    if (hearts <= 0) return tired(state);
    return cue(withTask({ ...state, hearts }, { slips: task.slips + 1, help: task.help + 1, note, ...change }), "tryAgain");
}

function solved(state: TowerState, note: Line, change: Record<string, unknown> = {}): TowerState {
    const task = state.task!, type = slot(task.type);
    const learned = task.type === "opening" && !state.learned.includes(task.opening) ? [...state.learned, task.opening] : state.learned;
    const topRating = task.type === "puzzle" ? Math.max(state.topRating, task.puzzle.rating) : state.topRating;
    const next = { ...state, learned, topRating, fought: state.fought + 1, done: { ...state.done, [type]: state.done[type] + 1 } };
    return after(cue(withTask(next, { ...ended, note, ...change }), "success"), task.type === "puzzle" && state.level > 1 ? 2000 : 1300, { type: "hit" });
}

// ----- The streak: hit now, or risk one more puzzle for a stronger hit -----

function streakUp(state: TowerState, change: Record<string, unknown>): TowerState {
    const task = state.task as StreakTask, count = task.count + 1;
    const gift: TowerState = count === 3 ? heal(state, 1) : count === STREAK_MAX ? { ...state, trained: state.trained + 1 } : state;
    const next = cue(withTask({
        ...gift, next: null, fought: state.fought + 1, done: { ...state.done, puzzle: state.done.puzzle + 1 },
        streakBest: Math.max(state.streakBest, count), topRating: Math.max(state.topRating, task.puzzle.rating),
        say: count === STREAK_MAX ? line("sayLongest") : line("sayGathers", { hit: streakHit(gift, count) }),
    }, { ...change, ...ended, count, between: true, note: line(`noteStreak_${count}`) }), "star");
    return count === STREAK_MAX ? after(next, 2000, { type: "hit" }) : next;
}

function another(state: TowerState, change: Partial<StreakTask>): TowerState {
    const task = state.task as StreakTask, [puzzle, ...puzzles] = state.kit.puzzles;
    if (!puzzle) return { ...state, say: line("sayNoPuzzles") };
    return awaitReply({
        ...state, kit: { ...state.kit, puzzles }, lastRating: puzzle.rating,
        task: { ...task, ...puzzleBoard(puzzle), left: task.limit, age: 0, between: false, ...change },
    }, 600);
}

function breakStreak(state: TowerState, note: Line): TowerState {
    const task = state.task as StreakTask;
    const next = cue(withTask({ ...state, say: line(task.count ? "sayHalf" : "sayNextTime") }, { ...ended, lost: true, note }), "tryAgain");
    return after(next, 2600, { type: task.count ? "hit" : "bite" });
}

// ----- The opening book: choose an opening, play its lines without a mistake -----

function startLine(state: TowerState, opening: string, number: number): TowerState {
    const task = openingTask(opening, number, Infinity, taskSeconds(state.level, "opening", ""), "", true);
    return awaitReply({ ...state, book: { opening, line: number, phase: "play" }, task }, 700);
}

// The bonus of each perfect line: a shield in every fight, all hearts, stronger hits.
export const LINE_BONUSES = ["shield", "hearts", "trained"] as const;
function lineDone(state: TowerState, change: Record<string, unknown>): TowerState {
    const task = state.task as OpeningTask, number = state.book.line;
    const gift: Partial<TowerState> = [{ startShield: state.startShield + 1 }, { hearts: MAX_HEARTS }, { trained: state.trained + 1 }][number];
    return cue(withTask({
        ...state, ...gift, next: null, book: { ...state.book, phase: "good" }, done: { ...state.done, opening: state.done.opening + 1 },
        learned: state.learned.includes(task.opening) ? state.learned : [...state.learned, task.opening],
    }, { ...change, ...ended, note: line(`notePerfect_${LINE_BONUSES[number]}`) }), "success");
}

function failLine(state: TowerState, late: boolean): TowerState {
    const task = state.task as OpeningTask, expected = solution(task), move = new Chess(task.fen).moves({ verbose: true }).find(option => option.from === expected.from && option.to === expected.to);
    const castles = move?.san.startsWith("O-O"), values = { piece: move?.piece ?? "p", square: expected.to };
    return cue(withTask({ ...state, next: null, book: { ...state.book, phase: "bad" } },
        { ...ended, lost: true, note: line(`${late ? "noteLineLate" : "noteLineWrong"}${castles ? "Castle" : ""}`, values) }), "tryAgain");
}

// ----- Moves -----

function move(state: TowerState, from: string, to: string): TowerState {
    const task = state.task;
    if (!task || task.done || !targets(task, from).includes(to)) return state;
    if (task.type === "solo") {
        const men = playSoloMove(task.men, { from, to })!;
        if (isSolved(men)) return solved(state, line("noteSoloDone"), { men });
        if (isStuck(men)) return slip(state, line("noteSoloStuck"), { men: parsePieces(task.pieces) });
        return cue(withTask(state, { men, help: 0, wrong: "", note: line("noteSoloLeft", { count: men.length }) }), "capture");
    }
    if (task.type === "quiz" || task.type === "find") return state;
    const game = new Chess(task.fen), played = game.move({ from, to, promotion: "q" }), puzzle = task.type !== "opening";
    // Any checkmate solves a puzzle, like on Lichess.
    const mates = puzzle && game.isCheckmate();
    if (task.moves[task.at].slice(0, 4) !== from + to && !mates) {
        return slip(state, line(!puzzle ? "noteOtherMove" : task.puzzle.mate ? "noteNotMate" : "noteStrongerMove"), { wrong: to });
    }
    const change = { fen: game.fen(), last: [from, to], at: task.at + 1 };
    if (!mates && change.at < task.moves.length) {
        return awaitReply(cue(withTask(state, { ...change, help: 0, wrong: "", note: line(task.side === "w" ? "noteBlackReplies" : "noteWhiteReplies") }), played.captured ? "capture" : "move"), 450);
    }
    if (task.type === "streak") return streakUp(state, change);
    if (task.type === "opening") return task.study ? lineDone(state, change) : solved(state, line("noteOpeningDone", { opening: task.opening }), change);
    const reveal = state.level > 1 ? "Kind" : "";
    return solved(state, line(`${task.puzzle.mate ? "noteMate" : "noteRight"}${reveal}`, { kind: task.puzzle.kind }), change);
}

function respond(state: TowerState): TowerState {
    const task = state.task;
    if (!task || !("moves" in task) || task.done || task.at >= task.moves.length) return { ...state, next: null };
    const game = new Chess(task.fen), reply = task.moves[task.at];
    const played = game.move({ from: reply.slice(0, 2), to: reply.slice(2, 4), promotion: reply[4] ?? "q" });
    return cue(withTask({ ...state, next: null }, { fen: game.fen(), last: [played.from, played.to], at: task.at + 1 }), played.captured ? "capture" : "move");
}

function square(state: TowerState, name: string): TowerState {
    const task = state.task;
    if (task?.type !== "find" || task.done) return state;
    const wanted = task.squares[task.step];
    if (name !== wanted) return slip(state, line("noteOtherSquare", { square: name, wanted }), { wrong: name });
    if (task.step + 1 >= task.squares.length) return solved(state, line("noteSquaresDone"));
    return cue(withTask(state, { step: task.step + 1, help: 0, wrong: "", note: line("noteRight") }), "star");
}

function hint(state: TowerState): TowerState {
    const task = state.task;
    if (!task || task.done || levelOf(state).noHints || task.type === "streak" || task.type === "quiz" || (task.type === "opening" && task.study)) return state;
    // The clouds open for a few seconds.
    const change = { slips: task.slips + 1, help: task.help + 1, wrong: "", age: Math.min(task.age, COVER_AFTER - 5) };
    if (task.type === "solo" && !solveSolo(task.men)) return withTask(state, { ...change, men: parsePieces(task.pieces), note: line("noteSoloAgain") });
    const note = task.type === "find" ? line(task.help ? "hintSquare" : "hintLetters")
        : task.help ? line("hintTwoSquares") : task.type === "puzzle" && state.level > 1 ? line("hintKind", { kind: task.puzzle.kind }) : line("hintPiece");
    return withTask(state, { ...change, note });
}

function tick(state: TowerState): TowerState {
    const task = state.task;
    if (!task || !ticking(state)) return state;
    if (task.left > 1) {
        const hides = task.trick === "cover" && task.age + 1 === COVER_AFTER;
        return withTask(state, { left: task.left - 1, age: task.age + 1, ...(hides ? { note: line("noteCovered") } : {}) });
    }
    const late = withTask(state, { left: 0 });
    if (task.type === "quiz") return answer(late, -1);
    if (task.type === "streak") return breakStreak(late, line("noteStreakLate"));
    if (task.type === "opening" && task.study) return failLine(late, true);
    // The right move is shown. After a wrong turn in solo chess it is the first move of the start position.
    const men = task.type === "solo" && !solveSolo(task.men) ? { men: parsePieces(task.pieces) } : {};
    return after(cue(withTask(late, { ...ended, ...men, lost: true, note: line("noteLate") }), "tryAgain"), 2600, { type: "bite" });
}

function answer(state: TowerState, choice: number): TowerState {
    const task = state.task;
    if (task?.type !== "quiz" || task.picked !== null) return state;
    const right = choice === task.asks[task.step].correct ? 1 : 0;
    return cue(withTask({ ...state, fought: state.fought + right, done: { ...state.done, quiz: state.done.quiz + right } }, { picked: choice, right: task.right + right }), right ? "star" : "tryAgain");
}

// ----- Blows -----

function hit(state: TowerState): TowerState {
    const { task, foe } = state;
    if (!task || !foe) return { ...state, next: null };
    const strength = worth(state, task), rested = { ...state, task: null, rests: task.type };
    if (task.type === "find") return after(cue({ ...rested, shield: state.shield + strength, effect: "guard", say: line("sayShield") }, "card"), 1100, { type: "bite" });
    const struck = strike(foe, task.type, strength), asleep = HEADS.some(head => foe.heads[head] > 0 && !struck.heads[head]);
    const say = !struck.hp ? `bye_${foe.kind}` : asleep ? "sayHeadAsleep" : struck.loss > strength ? "sayWeakSpot" : task.type === "streak" && task.count > 2 ? "sayGreatStreak" : "sayGoodHit";
    return after(cue({ ...rested, foe: struck, effect: "hit", say: line(say) }, struck.hp ? "capture" : "success"), 1300, { type: struck.hp ? "bite" : "beaten" });
}

function bite(state: TowerState): TowerState {
    const { foe, task } = state;
    if (!foe) return { ...state, next: null };
    const force = plannedHit(state, foe), pain = Math.max(0, force - state.shield);
    return after(cue({
        ...state, task: null, rests: task ? task.type : state.rests, hearts: Math.max(0, state.hearts - pain), shield: Math.max(0, state.shield - force), pain,
        foe: { ...foe, turn: foe.turn + 1 }, effect: pain ? "bite" : "block", say: pain ? line("sayBitten", { pain }) : line("sayBlocked"),
    }, pain ? "tryAgain" : "card"), 1200, { type: "turn" });
}

export function towerReducer(state: TowerState, action: TowerAction): TowerState {
    // While something plays out by itself, only the clock and new puzzles may pass.
    const waiting = !!state.next;
    switch (action.type) {
        case "puzzles": return { ...state, kit: { ...state.kit, puzzles: [...state.kit.puzzles, ...action.puzzles] } };
        case "tick": return tick(state);
        case "respond": return respond(state);
        case "hit": return hit(state);
        case "bite": return bite(state);
        case "turn": return state.hearts ? { ...state, next: null, effect: "", say: line("sayYourTurn") } : tired(state);
        case "beaten": {
            const beaten = { ...state, next: null, effect: "" as const };
            if (state.room !== TOP_ROOM) return cue({ ...beaten, screen: "prize" }, "celebrate");
            return cue({ ...beaten, screen: isLastTower(state.level, state.act) ? "win" : "above" }, "celebrate");
        }
        case "touch": return state.task?.waits ? withTask(state, { waits: false }) : state;
        case "skip": return state.task?.type === "streak" && !state.task.done && state.task.skips ? another({ ...state, next: null }, { skips: 0 }) : state;
    }
    if (waiting) return state;
    switch (action.type) {
        case "enter": return enter(state, action.room);
        case "toMap": return state.screen === "chest" ? toMap(state) : state;
        case "play": return play(state, action.task);
        case "move": return move(state.task?.waits ? withTask(state, { waits: false }) : state, action.from, action.to);
        case "square": return square(state, action.square);
        case "hint": return hint(state);
        case "another": return state.task?.type === "streak" && state.task.between ? another(state, {}) : state;
        case "cash": return state.task?.type === "streak" && state.task.between ? hit(state) : state;
        case "answer": return answer(state, action.choice);
        case "nextAsk": {
            const task = state.task;
            if (task?.type !== "quiz" || task.picked === null) return state;
            if (task.step < task.asks.length - 1) return withTask(state, { step: task.step + 1, picked: null, left: task.limit, age: 0 });
            return task.right ? hit(state) : bite(state);
        }
        case "openBook": return state.screen === "book" && state.book.phase === "pick" && findTowerOpening(action.opening) ? startLine(state, action.opening, 0) : state;
        case "nextLine": return state.book.phase === "good" && state.book.opening && state.book.line < 2 ? startLine(state, state.book.opening, state.book.line + 1) : state;
        case "leaveBook": return state.screen === "book" && state.book.phase !== "play" ? toMap(state) : state;
        case "reply": {
            if (state.screen !== "owl" || state.owl.picked !== null) return state;
            const right = action.choice === state.kit.riddles[0].correct ? 1 : 0;
            return cue({ ...state, owl: { ...state.owl, picked: action.choice, right: state.owl.right + right }, done: { ...state.done, quiz: state.done.quiz + right } }, right ? "star" : "tryAgain");
        }
        case "nextRiddle": {
            const { owl, kit } = state;
            if (state.screen !== "owl" || owl.picked === null) return state;
            const next = { ...state, kit: { ...kit, riddles: turned(kit.riddles, 1) } };
            if (owl.step < 2) return { ...next, owl: { ...owl, step: owl.step + 1, picked: null } };
            return toMap(heal({ ...next, startShield: state.startShield + (owl.right === 3 ? 1 : 0) }, Math.max(1, owl.right)));
        }
        case "invite": return state.screen === "prize" && !state.helpers.includes(action.helper) ? toMap(cue({ ...state, helpers: [...state.helpers, action.helper] }, "card")) : state;
        case "takeHearts": return state.screen === "prize" ? toMap(heal(state, PRIZE_HEARTS)) : state;
        case "rest": return state.screen === "fire" ? toMap(heal(state, REST_HEARTS)) : state;
        case "train": return state.screen === "fire" ? toMap({ ...state, trained: state.trained + 1 }) : state;
        case "climb": return state.screen === "above" ? toMap(heal({ ...state, act: state.act + 1, room: "a", path: ["a"] }, CLIMB_HEARTS)) : state;
        case "retry": {
            if (state.screen !== "tired" || !state.foe) return state;
            const rested = { ...state, hearts: MAX_HEARTS };
            // On the last level the tower starts again, and so do its puzzles.
            if (levelOf(state).restart) return toMap({ ...rested, room: "a", path: ["a"], lastRating: 0, kit: { ...state.kit, puzzles: [] } });
            // Elsewhere the monster stays as tired as it was: solved tasks are never lost.
            return { ...fight(rested, state.foe), fought: state.fought, say: line("sayBack") };
        }
    }
    return state;
}

// The three friends offered after a fight.
export const offers = (state: TowerState) => HELPER_IDS.filter(id => !state.helpers.includes(id)).slice(0, 3);

// ----- A saved climb -----

export interface TowerSave {
    v: 1;
    screen: "map" | "fight" | "prize" | "above" | "tired";
    level: number;
    act: number;
    path: RoomId[];
    hearts: number;
    shield: number;
    startShield: number;
    trained: number;
    helpers: HelperId[];
    foe: { hp: number; turn: number; heads: Record<Head, number> } | null;
    rests: TaskType | "";
    lastRating: number;
    done: TowerState["done"];
    fought: number;
    streakBest: number;
    topRating: number;
    learned: string[];
    openings: number;
    fell: number;
}
const SAVED_SCREENS = ["map", "fight", "prize", "above", "tired"] as const;

// Only quiet moments are saved: between tasks, with nothing playing out. Null otherwise.
export function saveOf(state: TowerState): TowerSave | null {
    const screen = SAVED_SCREENS.find(name => name === state.screen);
    if (!screen || state.task || state.next) return null;
    const { level, act, path, hearts, shield, startShield, trained, helpers, foe, rests, lastRating, done, fought, streakBest, topRating, learned, openings, fell } = state;
    return {
        v: 1, screen, level, act, path, hearts, shield, startShield, trained, helpers, foe: foe && { hp: foe.hp, turn: foe.turn, heads: foe.heads },
        rests, lastRating, done, fought, streakBest, topRating, learned, openings, fell,
    };
}

// Reads a saved climb and trusts nothing in it: anything that cannot happen in the game gives null.
export function readSave(value: unknown): TowerSave | null {
    if (!value || typeof value !== "object") return null;
    const raw = value as Record<string, unknown>;
    const number = (input: unknown, max: number, min = 0) => typeof input === "number" && Number.isInteger(input) && input >= min && input <= max ? input : null;
    const list = <T extends string>(input: unknown, allowed: readonly T[]): T[] | null =>
        Array.isArray(input) && new Set(input).size === input.length && input.every(item => allowed.includes(item)) ? input : null;
    const counts = <T extends string>(input: unknown, keys: readonly T[], max: number): Record<T, number> | null => {
        if (!input || typeof input !== "object") return null;
        const entries = keys.map(key => [key, number((input as Record<string, unknown>)[key], max)] as const);
        return entries.every(([, count]) => count !== null) ? Object.fromEntries(entries) as Record<T, number> : null;
    };
    const screen = SAVED_SCREENS.find(name => name === raw.screen), level = number(raw.level, TOWER_LEVELS.length - 1);
    if (raw.v !== 1 || !screen || level === null) return null;
    const act = number(raw.act, TOWER_LEVELS[level].towers.length - 1), path = list(raw.path, ROOM_IDS);
    if (act === null || path?.[0] !== "a" || path.some((room, index) => index > 0 && !nextRooms(path[index - 1]).includes(room))) return null;
    const hearts = number(raw.hearts, MAX_HEARTS, screen === "tired" ? 0 : 1), shield = number(raw.shield, 999), startShield = number(raw.startShield, 99), trained = number(raw.trained, 99);
    const helpers = list(raw.helpers, HELPER_IDS), rests = raw.rests === "" ? "" as const : TASK_TYPES.find(type => type === raw.rests);
    const lastRating = number(raw.lastRating, 4000), topRating = number(raw.topRating, 4000), done = counts(raw.done, COUNTED, 9999), fought = number(raw.fought, 9999);
    const streakBest = number(raw.streakBest, STREAK_MAX), learned = list(raw.learned, TOWER_OPENINGS.map(opening => opening.id)), openings = number(raw.openings, 9999), fell = number(raw.fell, 9999);
    if (hearts === null || shield === null || startShield === null || trained === null || !helpers || rests === undefined || lastRating === null || topRating === null
        || !done || fought === null || streakBest === null || !learned || openings === null || fell === null) return null;
    const room = path[path.length - 1], kind = roomKind(level, act, room);
    let foe: TowerSave["foe"] = null;
    if (screen !== "map") {
        if (!isMonster(kind) || !raw.foe || typeof raw.foe !== "object") return null;
        const whole = meet(level, kind, room === TOP_ROOM), saved = raw.foe as Record<string, unknown>;
        const hp = number(saved.hp, whole.max, screen === "fight" || screen === "tired" ? 1 : 0), turn = number(saved.turn, 9999), heads = counts(saved.heads, HEADS, whole.head);
        if (hp === null || turn === null || !heads || (kind === "lamya" && HEADS.reduce((sum, head) => sum + heads[head], 0) !== hp)) return null;
        foe = { hp, turn, heads };
    }
    return { v: 1, screen, level, act, path, hearts, shield, startShield, trained, helpers, foe, rests, lastRating, done, fought, streakBest, topRating, learned, openings, fell };
}

export function resumeClimb(save: TowerSave, kit: TowerKit): TowerState {
    const room = save.path[save.path.length - 1], kind = roomKind(save.level, save.act, room);
    const { foe, ...rest } = save, climb = { ...newClimb(save.level, kit), ...rest, room };
    return {
        ...climb, foe: foe && isMonster(kind) ? { ...meet(save.level, kind, room === TOP_ROOM), ...foe } : null,
        say: line(save.screen === "fight" ? "sayYourTurn" : save.screen === "map" ? "sayWhere" : isMonster(kind) ? `bye_${kind}` : "sayWhere"),
    };
}

// What a newly saved climb has won since the last one: a monster beaten on the way, if any.
export function beatenSince(before: TowerSave | null, now: TowerSave): MonsterId | null {
    if (before?.screen !== "fight" || (now.screen !== "prize" && now.screen !== "above")) return null;
    if (before.level !== now.level || before.act !== now.act || before.path.join() !== now.path.join()) return null;
    const kind = roomKind(now.level, now.act, now.path[now.path.length - 1]);
    return isMonster(kind) ? kind : null;
}
// The tower is won only from the last fight of the last tower.
export const canFinish = (save: TowerSave | null): save is TowerSave =>
    save?.screen === "fight" && isLastTower(save.level, save.act) && save.path[save.path.length - 1] === TOP_ROOM;

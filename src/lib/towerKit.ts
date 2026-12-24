import { Prisma } from "@prisma/client";
import { deepBlueQuiz } from "@/data/chess-history/deep-blue-quiz";
import { fischerSpassky1972 } from "@/data/chess-history/fischer-spassky-1972";
import { deepBlue } from "@/lib/chessHistory";
import { prisma } from "@/lib/db";
import SOLO_PUZZLES from "@/lib/soloChessPuzzles.json";
import { levelStart, type TowerAsk, type TowerKit, type TowerPuzzle, type TowerRiddle } from "@/lib/tower";
import { pickTowerPuzzles, TOWER_KINDS, towerStep, type PuzzleCandidate } from "@/lib/towerPuzzles";
import { quizBankPool } from "@/lib/visualQuizBank";
import type { VisualQuizLevel, VisualQuizTopic } from "@/lib/visualQuizLevels";

// Everything one climb needs besides its puzzles. Server-side only: the quiz bank is large.

const ASKS = 24, SOLOS = 12, SQUARE_SETS = 12, POOL_SIZE = 1500;
const QUIZ_LEVELS: VisualQuizLevel[] = ["easy", "easy", "medium", "hard", "very-hard", "expert"];
// The board tells enough for these; opening questions also need their moves.
const TOPICS: VisualQuizTopic[] = ["boardVision", "bestMove", "threat", "trades", "pawnStructure", "endgames", "sacrifice", "plan"];
// First and last number of the solo chess puzzles for each level: from 3 pieces up to 8.
const SOLO_RANGES = [[1, 14], [15, 45], [41, 65], [61, 80], [81, 100], [101, 120]];

function shuffled<T>(items: readonly T[]): T[] {
    const copy = [...items];
    for (let index = copy.length - 1; index > 0; index--) {
        const other = Math.floor(Math.random() * (index + 1));
        [copy[index], copy[other]] = [copy[other], copy[index]];
    }
    return copy;
}

// One question of every topic in turn, so three questions in a row are never alike.
function asks(level: number): TowerAsk[] {
    const byTopic = TOPICS.map(topic => shuffled(quizBankPool(QUIZ_LEVELS[level], topic).filter(question => !question.moves)));
    const order = shuffled(byTopic.filter(questions => questions.length));
    return Array.from({ length: Math.ceil(ASKS / order.length) }, (_, round) => order.flatMap(questions => questions[round] ?? [])).flat().slice(0, ASKS)
        .map(({ fen, prompt, choices, correct, explanation }) => ({ fen, prompt, choices, correct, explanation }));
}

export function historyRiddles(): TowerRiddle[] {
    const bg = deepBlueQuiz("bg");
    const machine = deepBlueQuiz("en").map((question, index): TowerRiddle => ({
        from: [deepBlue.title.en, deepBlue.title.bg], prompt: [question.prompt, bg[index].prompt], correct: question.correctOption,
        options: question.options.map((option, choice) => [option, bg[index].options[choice]] as const), explanation: [question.explanation, bg[index].explanation],
    }));
    const { title, quiz } = fischerSpassky1972;
    const champions = quiz.map((question): TowerRiddle => ({
        from: [title.en, title.bg], prompt: [question.prompt.en, question.prompt.bg], correct: question.correctOption,
        options: question.options.map(option => [option.en, option.bg] as const), explanation: [question.explanation.en, question.explanation.bg],
    }));
    return [...machine, ...champions];
}

const squareSet = () => {
    const names = new Set<string>();
    while (names.size < 5) names.add("abcdefgh"[Math.floor(Math.random() * 8)] + (1 + Math.floor(Math.random() * 8)));
    return [...names];
};

export function towerKit(level: number): Omit<TowerKit, "puzzles"> {
    const [first, last] = SOLO_RANGES[level];
    return {
        asks: asks(level), riddles: shuffled(historyRiddles()),
        solos: shuffled(SOLO_PUZZLES.slice(first - 1, last)).slice(0, SOLOS).map(puzzle => puzzle.pieces),
        squares: Array.from({ length: SQUARE_SETS }, squareSet),
    };
}

// The next puzzles of a climb, all rated above `after`.
export async function loadTowerPuzzles(level: number, after: number, count: number): Promise<TowerPuzzle[]> {
    const from = Math.max(after, levelStart(level) - 1);
    const load = (low: number, high: number) => prisma.$queryRaw<PuzzleCandidate[]>(Prisma.sql`
        SELECT id, fen, solution, rating, tags FROM "Puzzle"
        WHERE rating > ${low} AND rating <= ${high} AND tags && ${TOWER_KINDS}::text[]
        ORDER BY random()
        LIMIT ${POOL_SIZE}
    `);
    const puzzles = pickTowerPuzzles(await load(from, from + towerStep(level, from) * count * 2 + 100), level, from, count);
    if (puzzles.length) return puzzles;
    // Above the hardest puzzle there is nothing left to climb: stay among the hardest ones.
    const top = (await prisma.puzzle.aggregate({ _max: { rating: true }, where: { tags: { hasSome: TOWER_KINDS } } }))._max.rating;
    return top === null ? [] : pickTowerPuzzles(await load(top - 200, top), level, top - 200, count);
}

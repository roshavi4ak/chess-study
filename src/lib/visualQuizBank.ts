import { createHash } from "node:crypto";
import generated from "../data/visual-quiz-bank.json";
import { VISUAL_QUIZ_QUESTIONS, type QuizQuestion } from "./visualQuiz";
import { VISUAL_QUIZ_LEVELS, type QuizSection, type VisualQuizLevel, type VisualQuizTopic } from "./visualQuizLevels";

export type BankQuestion = QuizQuestion & { id: string; level: VisualQuizLevel };

const byLevel = new Map(VISUAL_QUIZ_LEVELS.map(level => {
    const authored = VISUAL_QUIZ_QUESTIONS[level].map(question => ({ ...question, level,
        id: "original-" + createHash("sha256").update(`${question.topic}:${question.fen}`).digest("hex").slice(0, 20) }));
    const imported = (generated[level] as unknown as (QuizQuestion & { id: string })[]).map(question => ({ ...question, level }));
    return [level, [...authored, ...imported]] as const;
}));
const byId = new Map([...byLevel.values()].flat().map(question => [question.id, question]));

export const quizBankQuestion = (id: string) => byId.get(id);
export const quizBankPool = (level: VisualQuizLevel, topic?: VisualQuizTopic) => (byLevel.get(level) ?? []).filter(question => !topic || question.topic === topic);

export type QuestionHistory = ReadonlyMap<string, { times: number; lastGivenAt: number }>;

// Randomize equally fresh items, but exhaust unseen questions before revisiting old ones.
export function orderQuizPool(questions: BankQuestion[], seen: QuestionHistory, reserved: ReadonlySet<string> = new Set()) {
    return questions.map(question => ({ question, seen: seen.get(question.id), reserved: Number(reserved.has(question.id)), random: Math.random() }))
        .sort((a, b) => a.reserved - b.reserved || (a.seen?.times ?? 0) - (b.seen?.times ?? 0) ||
            (a.seen?.lastGivenAt ?? 0) - (b.seen?.lastGivenAt ?? 0) || a.random - b.random)
        .map(row => row.question);
}

export function selectQuizRound(ordered: BankQuestion[], seen: QuestionHistory, length: number) {
    const selected: BankQuestion[] = [];
    const used = new Set<string>();
    for (const pool of [ordered.filter(question => !seen.has(question.id)), ordered]) {
        const topics = new Set<VisualQuizTopic>();
        for (const diversify of [true, false]) {
            for (const question of pool) {
                if (selected.length >= length) return selected;
                if (used.has(question.id) || (diversify && topics.has(question.topic))) continue;
                topics.add(question.topic);
                used.add(question.id);
                selected.push(question);
            }
        }
    }
    return selected;
}

// Topic-specific requests get first choice. Within each difficulty their pools are disjoint;
// mixed-topic sections can then take any remaining questions of that difficulty.
export function allocateQuizSections(sections: readonly QuizSection[], seen: QuestionHistory = new Map(), reserved: ReadonlySet<string> = new Set(), allowReserved = false) {
    const allocated: BankQuestion[][] = [];
    const used = new Set<string>();
    const indexes = sections.map((_, index) => index).sort((a, b) => Number(!sections[a].topic) - Number(!sections[b].topic));
    for (const index of indexes) {
        const { level, topic, count } = sections[index];
        const pool = quizBankPool(level, topic || undefined).filter(question => !used.has(question.id));
        const freshPool = orderQuizPool(pool.filter(question => !reserved.has(question.id)), seen);
        const selected = selectQuizRound(freshPool, seen, count);
        if (allowReserved && selected.length < count) {
            const fallback = orderQuizPool(pool.filter(question => reserved.has(question.id)), seen);
            selected.push(...selectQuizRound(fallback, seen, count - selected.length));
        }
        if (selected.length < count) return { ok: false as const, index, available: selected.length };
        for (const question of selected) used.add(question.id);
        allocated[index] = selected;
    }
    return { ok: true as const, allocated };
}

export function quizMixRevision(sections: readonly QuizSection[]) {
    return createHash("sha256").update(JSON.stringify(sections.map(({ level, topic, count }) => [level, topic, count]))).digest("hex").slice(0, 24);
}

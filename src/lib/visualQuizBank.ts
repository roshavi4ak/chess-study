import { createHash } from "node:crypto";
import calibrated from "../data/visual-quiz-calibrated.json";
import generated from "../data/visual-quiz-bank.json";
import { VISUAL_QUIZ_QUESTIONS, type QuizQuestion } from "./visualQuiz";
import { DEFAULT_QUIZ_LENGTH, QUIZ_ROUND_TOPICS, VISUAL_QUIZ_LEVELS, type QuizSection, type VisualQuizLevel, type VisualQuizTopic } from "./visualQuizLevels";

export type BankQuestion = QuizQuestion & { id: string; level: VisualQuizLevel };
type CalibratedQuestion = BankQuestion & { motif: string; mate?: true };

const calibratedByLevel = new Map<VisualQuizLevel, CalibratedQuestion[]>();
const byLevel = new Map(VISUAL_QUIZ_LEVELS.map(level => {
    const authored = VISUAL_QUIZ_QUESTIONS[level].map(question => ({ ...question, level,
        id: "original-" + createHash("sha256").update(`${question.topic}:${question.fen}`).digest("hex").slice(0, 20) }));
    const imported = (generated[level] as unknown as (QuizQuestion & { id: string })[]).map(question => ({ ...question, level }));
    const updated = (calibrated[level] as unknown as Omit<CalibratedQuestion, "level">[]).map(question => ({ ...question, level }));
    calibratedByLevel.set(level, updated);
    const pool = new Map([...authored, ...imported, ...updated].map(question => [question.id, question]));
    return [level, [...pool.values()]] as const;
}));
const byId = new Map([...byLevel.values()].flat().map(question => [question.id, question]));

export const quizBankQuestion = (id: string) => byId.get(id);
export const quizBankPool = (level: VisualQuizLevel, topic?: VisualQuizTopic) => (byLevel.get(level) ?? []).filter(question => !topic || question.topic === topic);

export type QuestionHistory = ReadonlyMap<string, { times: number; lastGivenAt: number }>;

export function selectCalibratedQuizRound(level: VisualQuizLevel, seen: QuestionHistory = new Map(), reserved: ReadonlySet<string> = new Set()) {
    const pool = calibratedByLevel.get(level) ?? [];
    const ordered = orderQuizPool(pool.filter(question => !reserved.has(question.id)), seen);
    const topicUses = new Map<string, number>();
    const motifUses = new Map<string, number>();
    for (const question of pool) {
        const times = seen.get(question.id)?.times ?? 0;
        const motif = `${question.topic}:${question.motif}`;
        topicUses.set(question.topic, (topicUses.get(question.topic) ?? 0) + times);
        motifUses.set(motif, (motifUses.get(motif) ?? 0) + times);
    }

    const selected: CalibratedQuestion[] = [];
    // Choose the slots with no non-mating alternative first, then enforce one mating question at most.
    const slots = QUIZ_ROUND_TOPICS.map(topics => {
        const matches = ordered.filter(question => (topics as readonly VisualQuizTopic[]).includes(question.topic));
        return { matches, onlyMate: matches.every(question => question.mate) };
    }).sort((a, b) => Number(b.onlyMate) - Number(a.onlyMate));

    for (const { matches } of slots) {
        const mateAlreadySelected = selected.some(question => question.mate);
        const candidates = matches.filter(question => !mateAlreadySelected || !question.mate);
        const question = candidates.sort((a, b) =>
            (seen.get(a.id)?.times ?? 0) - (seen.get(b.id)?.times ?? 0) ||
            (topicUses.get(a.topic) ?? 0) - (topicUses.get(b.topic) ?? 0) ||
            (motifUses.get(`${a.topic}:${a.motif}`) ?? 0) - (motifUses.get(`${b.topic}:${b.motif}`) ?? 0)
        )[0];
        if (!question) return [];
        selected.push(question);
    }
    return selected.map(question => ({ question, random: Math.random() }))
        .sort((a, b) => a.random - b.random).map(({ question }) => question);
}

export function guestQuizRounds() {
    return Object.fromEntries(VISUAL_QUIZ_LEVELS.map(level => {
        const seen = new Map<string, { times: number; lastGivenAt: number }>();
        const rounds = Array.from({ length: 3 }, (_, index) => {
            const questions = selectCalibratedQuizRound(level, seen);
            for (const { id } of questions) seen.set(id, { times: 1, lastGivenAt: index });
            return questions.map(({ topic, fen, prompt, choices, correct, explanation, moves }) =>
                ({ topic, fen, prompt, choices, correct, explanation, moves }));
        });
        return [level, rounds];
    })) as Record<VisualQuizLevel, QuizQuestion[][]>;
}

// Randomize equally fresh items, but exhaust unseen questions before revisiting old ones.
export function orderQuizPool<Question extends BankQuestion>(questions: Question[], seen: QuestionHistory, reserved: ReadonlySet<string> = new Set()) {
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
        const excluded = new Set([...used, ...reserved]);
        const selected: BankQuestion[] = !topic && count === DEFAULT_QUIZ_LENGTH ? selectCalibratedQuizRound(level, seen, excluded) : [];
        if (!selected.length) {
            const available = pool.filter(question => !reserved.has(question.id));
            const preferred = new Set(calibratedByLevel.get(level)?.map(question => question.id));
            const ordered = orderQuizPool(available, seen).sort((a, b) => Number(preferred.has(b.id)) - Number(preferred.has(a.id)));
            selected.push(...selectQuizRound(ordered, seen, count));
        }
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

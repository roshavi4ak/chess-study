export const VISUAL_QUIZ_LEVELS = ["easy", "medium", "hard", "very-hard", "expert"] as const;

export type VisualQuizLevel = typeof VISUAL_QUIZ_LEVELS[number];

export const VISUAL_QUIZ_TOPICS = ["boardVision", "rules", "bestMove", "openings", "evaluation", "sacrifice", "endgames", "pawnStructure", "threat", "trades", "plan"] as const;
export type VisualQuizTopic = typeof VISUAL_QUIZ_TOPICS[number];

export const MIXED_QUIZ_TAG = "quiz:custom";
export const DEFAULT_QUIZ_LENGTH = 8;
export const MAX_QUIZ_SECTIONS = VISUAL_QUIZ_LEVELS.length * (VISUAL_QUIZ_TOPICS.length + 1);

export const QUIZ_ROUND_TOPICS = [
    ["boardVision"], ["bestMove"], ["threat"], ["trades"], ["pawnStructure"], ["endgames"],
    ["plan", "evaluation"], ["openings", "rules", "sacrifice"],
] as const satisfies readonly (readonly VisualQuizTopic[])[];

export type QuizSection = { level: VisualQuizLevel; topic: VisualQuizTopic | ""; count: number };
export type QuizMix = { revision: string; sections: QuizSection[] };

export function isVisualQuizTopic(value: unknown): value is VisualQuizTopic {
    return VISUAL_QUIZ_TOPICS.some(topic => topic === value);
}

export function isVisualQuizLevel(value: unknown): value is VisualQuizLevel {
    return VISUAL_QUIZ_LEVELS.some(level => level === value);
}

export function isVisualQuizTag(tag: string | null | undefined): tag is typeof MIXED_QUIZ_TAG | `quiz:${VisualQuizLevel}` {
    return tag === MIXED_QUIZ_TAG || !!tag?.startsWith("quiz:") && isVisualQuizLevel(tag.slice(5));
}

export function isQuizSection(value: unknown): value is QuizSection {
    if (!value || typeof value !== "object") return false;
    const section = value as Partial<QuizSection>;
    return isVisualQuizLevel(section.level) && (section.topic === "" || isVisualQuizTopic(section.topic)) &&
        Number.isSafeInteger(section.count) && (section.count ?? 0) > 0;
}

export const quizQuestionCount = (sections: readonly QuizSection[]) => sections.reduce((total, section) => total + section.count, 0);

export function readQuizMix(value: unknown): QuizMix | undefined {
    if (!value || typeof value !== "object") return;
    const { revision, sections } = value as Partial<QuizMix>;
    if (typeof revision !== "string" || !/^[a-f0-9]{24}$/.test(revision) || !Array.isArray(sections) ||
        !sections.length || sections.length > MAX_QUIZ_SECTIONS || !sections.every(isQuizSection)) return;
    return { revision, sections };
}

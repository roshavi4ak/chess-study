import type { QuizQuestion, QuizText } from "./visualQuiz";

type QuizAnswer = {
    fen: string;
    moves: string | null;
    prompt: QuizText;
    selected: QuizText;
    correct: QuizText;
    explanation: QuizText;
    success: boolean;
};

export function quizAnswerDetails(questions: readonly QuizQuestion[], answers: number[]) {
    return {
        quizAnswers: questions.map((question, index) => ({
            fen: question.fen,
            moves: question.moves ?? null,
            prompt: [...question.prompt],
            selected: [...question.choices[answers[index]]],
            correct: [...question.choices[question.correct]],
            explanation: [...question.explanation],
            success: answers[index] === question.correct,
        })),
    };
}

function isQuizText(value: unknown): value is QuizText {
    return Array.isArray(value) && value.length === 2 && value.every(text => typeof text === "string");
}

function isQuizAnswer(value: unknown): value is QuizAnswer {
    if (!value || typeof value !== "object") return false;
    const answer = value as Partial<QuizAnswer>;
    return typeof answer.fen === "string" && (answer.moves === null || typeof answer.moves === "string") &&
        typeof answer.success === "boolean" && isQuizText(answer.prompt) && isQuizText(answer.selected) &&
        isQuizText(answer.correct) && isQuizText(answer.explanation);
}

export function readQuizAnswers(value: unknown): QuizAnswer[] {
    return Array.isArray(value) && value.every(isQuizAnswer) ? value : [];
}

import { levelKey } from "./curriculum";
import { isCompletion, type PlaySessionRecord, type PracticeAttemptRecord, type PuzzleAttemptRecord } from "./dailyMission";
import { isVisualQuizTag, MIXED_QUIZ_TAG, type QuizMix } from "./visualQuizLevels";

export const HOMEWORK_ACTIVITIES = {
    STREAK: "/fun/streak",
    COORDINATES: "/fun/coordinates",
    BOT_GAME: "/play/bots",
    SOLO_CHESS: "/fun/solo",
    NOTATION: "/fun/notation",
    LEVEL_PRACTICE: "/levels",
    MINIGAME: "/games",
    RACE: "/race",
    DUEL: "/race",
    "quiz:easy": "/fun/visual-quiz?level=easy",
    "quiz:medium": "/fun/visual-quiz?level=medium",
    "quiz:hard": "/fun/visual-quiz?level=hard",
    "quiz:very-hard": "/fun/visual-quiz?level=very-hard",
    "quiz:expert": "/fun/visual-quiz?level=expert",
    [MIXED_QUIZ_TAG]: "/fun/visual-quiz",
} as const;

export function isHomeworkActivity(tag: string | null | undefined): tag is keyof typeof HOMEWORK_ACTIVITIES {
    return !!tag && Object.prototype.hasOwnProperty.call(HOMEWORK_ACTIVITIES, tag);
}

export function homeworkActivityHref(tag: keyof typeof HOMEWORK_ACTIVITIES, assignmentId: string) {
    const href = HOMEWORK_ACTIVITIES[tag];
    return isVisualQuizTag(tag) ? `${href}${href.includes("?") ? "&" : "?"}assignment=${encodeURIComponent(assignmentId)}` : href;
}

export interface AssignmentRecord {
    id: string;
    kind: "PRACTICE" | "PUZZLE_THEME" | "LEVEL" | "ACTIVITY";
    studentId: string | null;
    practiceId: string | null;
    practiceName: string | null;
    tag: string | null; // Puzzle theme, or the level id for LEVEL homework
    quizMix?: QuizMix;
    target: number;
    note: string | null;
    dueOn: string; // Sofia calendar day, inclusive
    createdAt: Date;
}

export interface AssignmentProgress extends AssignmentRecord {
    done: number;
    complete: boolean;
    overdue: boolean;
}

// Only work done after the coach set the homework counts towards it.
export function getAssignmentProgress(
    assignment: AssignmentRecord,
    practiceAttempts: PracticeAttemptRecord[],
    puzzleAttempts: PuzzleAttemptRecord[],
    today: string,
    playSessions: PlaySessionRecord[] = [],
    before?: Date,
): AssignmentProgress {
    const since = assignment.createdAt.getTime();
    const until = before?.getTime() ?? Infinity;
    const inWindow = ({ createdAt }: { createdAt: Date }) => createdAt.getTime() >= since && createdAt.getTime() < until;
    let done = 0;
    if (assignment.kind === "PRACTICE") {
        const lines = new Set(practiceAttempts
            .filter(attempt => attempt.practiceId === assignment.practiceId && isCompletion(attempt.status) && inWindow(attempt))
            .map(attempt => attempt.nodeId));
        done = lines.size;
    } else if (assignment.kind === "LEVEL") {
        done = playSessions.some(session => session.kind === "LEVEL_TEST" && session.won && session.key === levelKey(assignment.tag ?? "") && inWindow(session)) ? 1 : 0;
    } else if (assignment.kind === "ACTIVITY") {
        const quiz = isVisualQuizTag(assignment.tag);
        const mixedKey = assignment.quizMix && `${MIXED_QUIZ_TAG}:${assignment.id}:${assignment.quizMix.revision}`;
        done = playSessions.filter(session => inWindow(session) && (quiz
            ? session.kind === "VISUAL_QUIZ" && (assignment.tag === MIXED_QUIZ_TAG ? session.key === mixedKey : session.key === `${assignment.tag}:${assignment.id}` || session.key === assignment.tag)
            : session.kind === assignment.tag)).length;
    } else {
        done = puzzleAttempts
            .filter(attempt => assignment.tag && attempt.tags.includes(assignment.tag) && inWindow(attempt))
            .length;
    }
    const complete = done >= assignment.target;
    return { ...assignment, done: Math.min(done, assignment.target), complete, overdue: !complete && assignment.dueOn < today };
}

// The daily mission only shows homework whose deadline has not passed.
export function isVisibleToStudent(assignment: AssignmentRecord, today: string) {
    return assignment.dueOn >= today;
}

import { ACTIVE_DAY_PUZZLES, groupLineHistories, isCompletion, type PlaySessionRecord, type PracticeAttemptRecord, type PracticeInfo, type PuzzleAttemptRecord } from "./dailyMission";
import { EFFORT_POINTS, MAX_PLAY_POINTS, MAX_PUZZLE_POINTS } from "./effortBoard";
import { nextLeagueMonth } from "./leagues";
import { isLineMastered, sofiaDay, weekDays } from "./reviewSchedule";

export function monthlyLeagueEffort({ monthStart, through, practiceAttempts, puzzleAttempts, playSessions, practices }: {
    monthStart: string;
    through: Date;
    practiceAttempts: PracticeAttemptRecord[];
    puzzleAttempts: PuzzleAttemptRecord[];
    playSessions: PlaySessionRecord[];
    practices: Map<string, PracticeInfo>;
}) {
    const nextMonth = nextLeagueMonth(monthStart);
    const practice = practiceAttempts.filter(attempt => attempt.createdAt <= through && sofiaDay(attempt.createdAt) < nextMonth);
    const puzzlesByDay = new Map<string, number>();
    const sessionsByWeek = new Map<string, number>();
    const activeDays = new Set<string>();

    for (const attempt of puzzleAttempts) {
        const day = sofiaDay(attempt.createdAt);
        if (day < monthStart || day >= nextMonth || attempt.createdAt > through) continue;
        puzzlesByDay.set(day, (puzzlesByDay.get(day) ?? 0) + 1);
    }

    const puzzlesByWeek = new Map<string, number>();
    for (const [day, count] of puzzlesByDay) {
        if (count >= ACTIVE_DAY_PUZZLES) activeDays.add(day);
        const monday = weekDays(day)[0];
        puzzlesByWeek.set(monday, (puzzlesByWeek.get(monday) ?? 0) + count);
    }
    for (const attempt of practice) {
        const day = sofiaDay(attempt.createdAt);
        if (day >= monthStart && isCompletion(attempt.status)) activeDays.add(day);
    }
    for (const session of playSessions) {
        const day = sofiaDay(session.createdAt);
        if (day < monthStart || day >= nextMonth || session.createdAt > through) continue;
        activeDays.add(day);
        const monday = weekDays(day)[0];
        sessionsByWeek.set(monday, (sessionsByWeek.get(monday) ?? 0) + 1);
    }

    let mastered = 0;
    for (const attempts of groupLineHistories(practice, practices).values()) {
        if (isLineMastered(attempts) && !isLineMastered(attempts.filter(attempt => sofiaDay(attempt.createdAt) < monthStart))) mastered++;
    }

    const puzzlePoints = [...puzzlesByWeek.values()].reduce((total, count) => total + Math.min(count * EFFORT_POINTS.puzzle, MAX_PUZZLE_POINTS), 0);
    const playPoints = [...sessionsByWeek.values()].reduce((total, count) => total + Math.min(count * EFFORT_POINTS.playSession, MAX_PLAY_POINTS), 0);
    return {
        points: activeDays.size * EFFORT_POINTS.activeDay + mastered * EFFORT_POINTS.masteredLine + puzzlePoints + playPoints,
        practiceDays: activeDays.size,
        practiceWeeks: new Set([...activeDays].map(day => weekDays(day)[0])).size,
    };
}

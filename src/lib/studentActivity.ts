export const activityResults = {
    puzzle: ["viewed", "solved", "failed"],
    puzzleReview: ["viewed", "solved", "failed"],
    practice: ["viewed", "PERFECT", "COMPLETED", "PARTIAL"],
    opening: ["viewed", "COMPLETED"],
    streak: ["viewed", "started", "COMPLETED"],
    coordinates: ["viewed", "started", "COMPLETED"],
    notation: ["viewed", "started", "COMPLETED"],
    solo: ["viewed", "started", "solved", "assisted"],
    tower: ["viewed", "started", "COMPLETED"],
    minigame: ["viewed", "started", "COMPLETED", "failed"],
    defense: ["viewed", "started", "COMPLETED"],
    endgame: ["viewed", "started", "studied", "solved", "failed", "assisted"],
    freeplay: ["viewed", "started", "COMPLETED"],
    bot: ["viewed", "started", "win", "loss", "draw", "aborted", "COMPLETED"],
    lichess: ["started", "win", "loss", "draw", "aborted", "COMPLETED"],
    levelPractice: ["viewed", "studied", "started", "COMPLETED"],
    levelTest: ["started", "passed", "failed"],
    visualQuiz: ["COMPLETED"],
    race: ["viewed", "joined", "started", "COMPLETED", "win", "loss"],
    duel: ["joined", "started", "COMPLETED", "win", "loss"],
    contest: ["viewed", "joined", "started", "COMPLETED"],
    tournament: ["viewed", "COMPLETED", "win"],
    watch: ["viewed", "studied"],
    challenge: ["viewed"],
    site: ["viewed"],
} as const;

export type ActivityKind = keyof typeof activityResults;
export type ActivityResult = typeof activityResults[ActivityKind][number];
export const activityKinds = Object.keys(activityResults) as ActivityKind[];
export const allActivityResults = [...new Set(activityKinds.flatMap(kind => activityResults[kind]))];

export function isActivityKind(value: string): value is ActivityKind {
    return Object.hasOwn(activityResults, value);
}

// Only known student-facing paths are accepted. Query strings and fragments can
// contain search text, invitation codes or private game tokens.
const pageKinds = {
    "/": "site", "/dashboard": "site", "/homework": "site", "/leaderboard": "site", "/fun": "site",
    "/cards": "site", "/certificates": "site", "/puzzles": "puzzle", "/puzzles/play": "puzzle",
    "/puzzles/review": "puzzleReview", "/practices": "practice", "/openings": "opening",
    "/games": "minigame", "/fun/endgames": "endgame", "/fun/defense": "defense",
    "/fun/streak": "streak", "/fun/coordinates": "coordinates", "/fun/notation": "notation",
    "/fun/solo": "solo", "/fun/tower": "tower", "/levels": "levelPractice", "/play": "freeplay", "/play/bots": "bot",
    "/race": "race", "/race/leaderboard": "race", "/race/contest": "contest",
    "/tournaments": "tournament", "/watch": "watch", "/challenges": "challenge",
} as const satisfies Record<string, ActivityKind>;

export type ActivityPage = keyof typeof pageKinds;
export const activityPages = Object.keys(pageKinds) as ActivityPage[];
const contentPages = [
    [/^\/puzzles\/([^/?#]{1,300})$/, "/puzzles"],
    [/^\/practices\/([\w-]{1,100})$/, "/practices"],
    [/^\/openings\/([\w-]{1,100})$/, "/openings"],
    [/^\/games\/([\w-]{1,100})$/, "/games"],
] as const;

export function activityPage(path: string) {
    if (Object.hasOwn(pageKinds, path)) return { kind: pageKinds[path as ActivityPage], page: path as ActivityPage, subject: "" };
    // These routes contain private identifiers. Keep only the section.
    if (/^\/race\/\d{4}(?:\/screen)?$/.test(path)) return { kind: "race", page: "/race", subject: "" } as const;
    if (/^\/certificates\/[\w-]{1,100}$/.test(path)) return { kind: "site", page: "/certificates", subject: "" } as const;
    for (const [pattern, page] of contentPages) {
        const match = pattern.exec(path);
        if (!match || match[1] === "create") continue;
        try {
            const subject = decodeURIComponent(match[1]);
            if (subject.length <= 100 && /^[\p{L}\p{N} ._-]+$/u.test(subject)) return { kind: pageKinds[page], page, subject };
        } catch { return null; }
    }
    return null;
}

const actionEvents = {
    openingComplete: ["opening", "COMPLETED", /^[\w-]{1,100}$/],
    streak: ["streak", "started", /^$/],
    coordinates: ["coordinates", "started", /^(white|black)$/],
    notation: ["notation", "started", /^notation:(write|play)-[1-4]$/],
    solo: ["solo", "started", /^[\w-]{1,64}$/],
    tower: ["tower", "started", /^[1-6]$/],
    minigame: ["minigame", "started", /^[\w-]{1,64}$/],
    minigameFailed: ["minigame", "failed", /^[\w-]{1,64}$/],
    defense: ["defense", "started", /^(?:[1-9]|10)$/],
    endgame: ["endgame", "started", /^[\w-]{1,64}$/],
    endgameLesson: ["endgame", "studied", /^[\w-]{1,64}$/],
    freeplay: ["freeplay", "started", /^$/],
    levelPractice: ["levelPractice", "started", /^[\w-]{1,64}$/],
    levelLesson: ["levelPractice", "studied", /^[\w-]{1,64}$/],
    levelTest: ["levelTest", "started", /^[\w-]{1,64}$/],
    watch: ["watch", "studied", /^$/],
} as const satisfies Record<string, readonly [ActivityKind, ActivityResult, RegExp]>;
export type StudentAction = keyof typeof actionEvents;

export function activityAction(action: string, subject: string) {
    if (!Object.hasOwn(actionEvents, action)) return null;
    const [kind, status, pattern] = actionEvents[action as StudentAction];
    if (!pattern.test(subject)) return null;
    return { kind, status, page: kind === "opening" ? "/openings" : null, subject };
}

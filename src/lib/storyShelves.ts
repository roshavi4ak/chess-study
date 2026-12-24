import type { ContinueStop } from "./continuePath";
import { getCardArtwork } from "./cardArtwork";

const art = (name: string) => `/img/cards/${name}.webp`;

// Every activity on "Play & learn" is a picture book. The shelves follow what the child wants to do.
export const SHELVES = [
    { id: "play", color: "#b4371f", books: [
        { key: "tower", href: "/fun/tower", art: art("world-mate") },
        { key: "games", href: "/games", art: art("world-knight") },
        { key: "bots", href: "/play/bots", art: art("bot-lion") },
        { key: "race", href: "/race", art: art("activity-race") },
        { key: "solo", href: "/fun/solo", art: art("activity-solo") },
    ] },
    { id: "solve", color: "#1f5fae", books: [
        { key: "streak", href: "/fun/streak", art: art("activity-streak") },
        { key: "visualQuiz", href: "/fun/visual-quiz", art: art("activity-puzzles") },
        { key: "defense", href: "/fun/defense", art: art("activity-defense") },
        { key: "endgames", href: "/fun/endgames", art: art("activity-endgames") },
        { key: "coordinates", href: "/fun/coordinates", art: art("activity-coordinates") },
    ] },
    { id: "learn", color: "#1e6b4f", books: [
        { key: "logicalChess", href: "/fun/logical-chess", art: art("activity-freeplay") },
        { key: "chessHistory", href: "/fun/history", art: art("opening-ruyLopez") },
        { key: "notation", href: "/fun/notation", art: art("activity-notation") },
        { key: "levels", href: "/levels", art: art("activity-levels") },
    ] },
    { id: "club", color: "#6b3fa0", books: [
        { key: "teams", href: "/challenges", art: art("activity-teamwork") },
        { key: "tournaments", href: "/tournaments", art: art("tournament") },
        { key: "cards", href: "/cards", art: art("theme-promotion") },
        { key: "certificates", href: "/certificates", art: art("theme-advancedPawn") },
    ] },
] as const;

export type BookKey = (typeof SHELVES)[number]["books"][number]["key"];

// Books that open without signing in: the first pages for a visitor or when the child's path cannot be loaded.
export const FIRST_PAGES = SHELVES.flatMap(shelf => [...shelf.books]).filter(book => ["games", "bots", "streak"].includes(book.key));

export function stopArtwork(stop: ContinueStop): string {
    const card = (kind: "practice" | "theme" | "bot" | "world", tag: string | null, name = "") =>
        getCardArtwork({ id: "", kind, practiceId: null, tag, name, tier: null, current: 0, nextTarget: null });
    switch (stop.kind) {
        case "homework": return art("activity-notation");
        case "puzzleReview": return art("activity-puzzles");
        case "review":
        case "newLine": return card("practice", null, stop.name);
        case "puzzles": return stop.tag ? card("theme", stop.tag) : art("activity-puzzles");
        case "level": return art("activity-levels");
        case "bot": return card("bot", stop.botId);
        case "game": return card("world", stop.worldId);
        case "endgame": return art("activity-endgames");
    }
}

import type { AnnotatedGameSource } from "./annotatedGame";
import { fischerSpassky1972 } from "../data/chess-history/fischer-spassky-1972";

type Translation = { en: string; bg: string };

export type HistoryQuizQuestion<Text = string> = {
    prompt: Text;
    options: Text[];
    correctOption: number;
    explanation: Text;
};

type HistoryPlayer = {
    name: Translation;
    role: Translation;
    bio: Translation;
    portrait: string;
    portraitPosition: string;
};

type HistorySection = {
    title: Translation;
    text: Translation;
    source?: { label: Translation; href: string };
};

export type HistoryReplay = {
    id: string;
    title: Translation;
    intro: Translation;
    whitePlayer: 0 | 1;
    game: AnnotatedGameSource;
    keyMoves: { ply: number; label: Translation }[];
};

export type HistoryLesson = {
    id: string;
    title: Translation;
    subtitle: Translation;
    intro: Translation;
    players: [HistoryPlayer, HistoryPlayer];
    sections: HistorySection[];
    matchTimeline?: (HistorySection & { period: Translation })[];
    gameEvent: Translation;
    gameSite: Translation;
    replays: [HistoryReplay, ...HistoryReplay[]];
    quiz: HistoryQuizQuestion<Translation>[];
    sources: { label: Translation; href: string }[];
};

export const historyLessons = [fischerSpassky1972];

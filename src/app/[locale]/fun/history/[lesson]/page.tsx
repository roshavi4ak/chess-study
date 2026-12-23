import Image from "next/image";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import ChessHistoryQuiz from "@/components/ChessHistoryQuiz";
import DeepBlueLesson from "@/components/DeepBlueLesson";
import GameViewer from "@/components/GameViewer";
import { Link } from "@/i18n/navigation";
import { buildAnnotatedGame } from "@/lib/annotatedGame";
import { historyLessons, type HistoryLesson, type HistoryReplay } from "@/lib/chessHistory";

export default async function ChessHistoryLessonPage({ params }: { params: Promise<{ lesson: string }> }) {
    const { lesson: id } = await params;
    const lesson = historyLessons.find(entry => entry.id === id);
    if (!lesson) notFound();

    const [activeLocale, t] = await Promise.all([getLocale(), getTranslations("ChessHistory")]);
    const locale = activeLocale === "bg" ? "bg" : "en";
    if (lesson.format === "deep-blue") return <DeepBlueLesson locale={locale} />;
    const [featuredReplay, ...additionalReplays] = lesson.replays;
    const quiz = lesson.quiz.map(({ prompt, options, correctOption, explanation }) => ({
        prompt: prompt[locale],
        options: options.map(option => option[locale]),
        correctOption,
        explanation: explanation[locale],
    }));

    return (
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
            <Link href="/fun/history" className="text-sm font-medium text-blue-700 hover:underline dark:text-blue-300">
                ← {t("lessons")}
            </Link>
            <article className="mt-4 space-y-10">
                <header className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-7 sm:px-9 sm:py-9 dark:border-amber-900 dark:bg-stone-900">
                    <p className="text-sm font-medium text-stone-700 dark:text-stone-300">{lesson.subtitle[locale]}</p>
                    <h1 className="max-w-3xl font-serif text-4xl font-semibold tracking-tight text-stone-950 sm:text-5xl dark:text-stone-50">{lesson.title[locale]}</h1>
                    <p className="max-w-2xl leading-relaxed text-stone-700 dark:text-stone-300">{lesson.intro[locale]}</p>
                    <nav aria-label={t("onThisPage")} className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium">
                        {lesson.matchTimeline && <a className="text-blue-800 underline underline-offset-4 dark:text-blue-200" href="#match-timeline">{t("matchTimeline")}</a>}
                        <a className="text-blue-800 underline underline-offset-4 dark:text-blue-200" href="#game-replays">{t("replays")}</a>
                        <a className="text-blue-800 underline underline-offset-4 dark:text-blue-200" href="#history-quiz">{t("quiz")}</a>
                    </nav>
                </header>
                <div className="grid gap-4 md:grid-cols-2">
                    {lesson.players.map(player => (
                        <section key={player.portrait} className="flex items-start gap-4 rounded-2xl border border-stone-200 p-4 sm:p-5 dark:border-stone-700">
                            <Image src={player.portrait} width={110} height={138} alt=""
                                className="aspect-[4/5] w-20 shrink-0 rounded-lg bg-stone-200 object-cover sm:w-28"
                                style={{ objectPosition: player.portraitPosition }} />
                            <div className="min-w-0 space-y-2">
                                <h2 className="font-serif text-2xl font-semibold text-stone-950 dark:text-stone-50">{player.name[locale]}</h2>
                                <p className="text-sm font-medium text-stone-700 dark:text-stone-300">{player.role[locale]}</p>
                                <p className="text-sm leading-relaxed text-stone-700 dark:text-stone-300">{player.bio[locale]}</p>
                            </div>
                        </section>
                    ))}
                </div>
                <div className="max-w-3xl space-y-6">
                    {lesson.sections.map(section => (
                        <section key={section.title.en} className="space-y-2">
                            <h2 className="font-serif text-2xl font-semibold text-stone-950 dark:text-stone-50">{section.title[locale]}</h2>
                            <p className="leading-relaxed text-stone-700 dark:text-stone-300">{section.text[locale]}</p>
                            {section.source && (
                                <a className="inline-block text-sm font-medium text-blue-700 underline dark:text-blue-300" href={section.source.href}>
                                    {section.source.label[locale]}
                                </a>
                            )}
                        </section>
                    ))}
                </div>
                {lesson.matchTimeline && (
                    <section id="match-timeline" aria-labelledby="match-timeline-title" className="max-w-3xl scroll-mt-5 space-y-5 border-t border-stone-200 pt-7 dark:border-stone-700">
                        <h2 id="match-timeline-title" className="font-serif text-3xl font-semibold text-stone-950 dark:text-stone-50">{t("matchTimeline")}</h2>
                        <ol role="list" className="ml-1 space-y-6 border-l border-amber-300 dark:border-amber-800">
                            {lesson.matchTimeline.map(entry => (
                                <li key={entry.period.en} className="relative space-y-1.5 pl-5">
                                    <span aria-hidden="true" className="absolute -left-1 top-2 size-2 rounded-full bg-amber-600 dark:bg-amber-400" />
                                    <p className="text-sm font-medium text-stone-600 dark:text-stone-300">{entry.period[locale]}</p>
                                    <h3 className="font-serif text-xl font-semibold text-stone-950 dark:text-stone-50">{entry.title[locale]}</h3>
                                    <p className="leading-relaxed text-stone-700 dark:text-stone-300">{entry.text[locale]}</p>
                                    {entry.source && (
                                        <a className="inline-block text-sm font-medium text-blue-700 underline dark:text-blue-300" href={entry.source.href}>
                                            {entry.source.label[locale]}
                                        </a>
                                    )}
                                </li>
                            ))}
                        </ol>
                    </section>
                )}
                <section id="game-replays" aria-labelledby="history-replay-title" className="scroll-mt-5 space-y-6 border-t border-stone-200 pt-7 dark:border-stone-700">
                    <h2 id="history-replay-title" className="font-serif text-3xl font-semibold text-stone-950 dark:text-stone-50">{t("replays")}</h2>
                    <section aria-labelledby={featuredReplay.id} className="space-y-4">
                        <h3 id={featuredReplay.id} className="font-serif text-2xl font-semibold text-stone-950 dark:text-stone-50">{featuredReplay.title[locale]}</h3>
                        <HistoryGameReplay lesson={lesson} replay={featuredReplay} locale={locale} keyMovesLabel={t("keyMoves")} />
                    </section>
                    {additionalReplays.map(replay => (
                        <details key={replay.id} className="rounded-xl border border-stone-200 p-4 dark:border-stone-700">
                            <summary className="cursor-pointer font-serif text-xl font-semibold text-stone-950 dark:text-stone-50">{replay.title[locale]}</summary>
                            <div className="mt-4 space-y-4">
                                <HistoryGameReplay lesson={lesson} replay={replay} locale={locale} keyMovesLabel={t("keyMoves")} />
                            </div>
                        </details>
                    ))}
                </section>
                <ChessHistoryQuiz key={`${id}-${locale}`} questions={quiz} />
                <details className="border-t border-stone-200 pt-5 text-sm text-stone-700 dark:border-stone-700 dark:text-stone-300">
                    <summary className="w-fit cursor-pointer font-semibold">{t("sources")}</summary>
                    <ul className="mt-3 list-disc space-y-2 pl-5">
                        {lesson.sources.map(source => (
                            <li key={source.href}><a className="text-blue-700 underline dark:text-blue-300" href={source.href}>{source.label[locale]}</a></li>
                        ))}
                    </ul>
                </details>
            </article>
        </main>
    );
}

function HistoryGameReplay({ lesson, replay, locale, keyMovesLabel }: {
    lesson: HistoryLesson;
    replay: HistoryReplay;
    locale: "en" | "bg";
    keyMovesLabel: string;
}) {
    const { game, study } = buildAnnotatedGame(replay.game, locale);
    game.headers = {
        ...game.headers,
        Event: lesson.gameEvent[locale],
        Site: lesson.gameSite[locale],
        White: lesson.players[replay.whitePlayer].name[locale],
        Black: lesson.players[replay.whitePlayer === 0 ? 1 : 0].name[locale],
    };
    const keyMoves = replay.keyMoves.map(({ ply, label }) => ({ ply, label: label[locale] }));

    return (
        <>
            <p className="max-w-3xl leading-relaxed text-stone-700 dark:text-stone-300">{replay.intro[locale]}</p>
            <GameViewer key={`${lesson.id}-${replay.id}-${locale}`} initialGame={game} study={study} scopeKeyboardShortcuts
                keyMoves={{ label: keyMovesLabel, moves: keyMoves }} />
        </>
    );
}

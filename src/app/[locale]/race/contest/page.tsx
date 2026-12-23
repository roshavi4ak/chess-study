"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSession } from "next-auth/react";
import { canHostCompetition } from "@/lib/accountRoles";
import { Link, useRouter } from "@/i18n/navigation";
import { createActivityContest, listContestOpeningLines, listContestPractices, listMyContests, type ContestSummary } from "@/app/actions/contest";
import QuizSectionFields from "@/components/QuizSectionFields";
import { isVisualQuizTopic } from "@/lib/visualQuizLevels";
import { CONTEST_DEFAULTS, CONTEST_LIMITS, type ContestTiebreak } from "@/lib/puzzleContest";

import { ACTIVITY_KINDS, MAX_ACTIVITY_SECTIONS, matchesOpeningSelection, validContestSectionCounts, validOpeningSelection, type ActivityKind, type ContestSection, type OpeningLineOption, type OpeningLineSelection } from "@/lib/activityContest";
import { NOTATION_LEVELS } from "@/lib/notationTrainer";
import { SOLO_BANDS } from "@/lib/soloChess";
import { WORLDS } from "@/lib/miniGames";

// Available puzzle themes, grouped for browsing.
const CATEGORY_GROUPS: { key: string; tags: string[] }[] = [
    { key: "groupMates", tags: ["mateIn1", "mateIn2", "mateIn3", "mateIn4", "backRankMate", "smotheredMate", "anastasiaMate", "arabianMate", "bodenMate", "doubleBishopMate", "dovetailMate", "hookMate", "killBoxMate", "vukovicMate"] },
    { key: "groupTactics", tags: ["fork", "pin", "skewer", "discoveredAttack", "doubleCheck", "hangingPiece", "trappedPiece", "deflection", "attraction", "clearance", "interference", "intermezzo", "capturingDefender", "sacrifice", "xRayAttack", "exposedKing", "kingsideAttack", "queensideAttack", "attackingF2F7"] },
    { key: "groupEndgames", tags: ["endgame", "pawnEndgame", "rookEndgame", "bishopEndgame", "knightEndgame", "queenEndgame", "queenRookEndgame", "promotion", "underPromotion", "advancedPawn", "zugzwang"] },
    { key: "groupOther", tags: ["opening", "middlegame", "defensiveMove", "quietMove", "enPassant", "castling", "oneMove", "short", "long"] },
];

const miniWorlds = WORLDS.filter(world => world.levels.some(level => level.type === "board"));

const fieldClass = "w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-2";

function OpeningLinePicker({ practiceId, selection, count, onChange }: {
    practiceId: string;
    selection?: OpeningLineSelection;
    count: number;
    onChange: (selection?: OpeningLineSelection) => void;
}) {
    const t = useTranslations("Contest");
    const [lines, setLines] = useState<OpeningLineOption[] | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let active = true;
        listContestOpeningLines(practiceId).then(result => {
            if (active) setLines(result);
        }).catch(() => {
            if (active) setFailed(true);
        });
        return () => { active = false; };
    }, [practiceId]);

    const valid = validOpeningSelection(selection);
    const matching = lines?.filter(line => matchesOpeningSelection(line, selection)).length;
    return <fieldset className="min-w-0 space-y-2 rounded-lg border border-gray-300 dark:border-gray-600 p-3 sm:col-span-4">
        <legend className="px-1 font-medium">{t("openingLines")}</legend>
        <label className="block max-w-xs space-y-1">
            <span className="sr-only">{t("openingLineMode")}</span>
            <select className={fieldClass} value={selection?.mode ?? "all"} onChange={event => {
                if (event.target.value === "range") onChange({ mode: "range", from: null, to: null });
                else if (event.target.value === "specific") onChange({ mode: "specific", ids: [] });
                else onChange();
            }}>
                <option value="all">{t("allOpeningLines")}</option>
                <option value="range">{t("openingLineRange")}</option>
                <option value="specific">{t("specificOpeningLines")}</option>
            </select>
        </label>
        {selection?.mode === "range" && <div className="grid max-w-sm grid-cols-2 gap-2">
            <label className="space-y-1"><span className="text-sm">{t("openingLineFrom")}</span>
                <input className={fieldClass} type="number" step={1} value={selection.from ?? ""}
                    onChange={event => onChange({ ...selection, from: event.target.value === "" ? null : event.target.valueAsNumber })} />
            </label>
            <label className="space-y-1"><span className="text-sm">{t("openingLineTo")}</span>
                <input className={fieldClass} type="number" step={1} value={selection.to ?? ""}
                    onChange={event => onChange({ ...selection, to: event.target.value === "" ? null : event.target.valueAsNumber })} />
            </label>
        </div>}
        {selection?.mode === "specific" && !!lines?.length && <div className="max-h-56 overflow-y-auto divide-y divide-gray-200 dark:divide-gray-700">
            {lines.map(line => <label className="flex items-start gap-2 py-2 text-sm" key={line.id}>
                <input className="mt-1" type="checkbox" checked={selection.ids.includes(line.id)} onChange={event => {
                    onChange({ mode: "specific", ids: event.target.checked
                        ? [...selection.ids, line.id] : selection.ids.filter(id => id !== line.id) });
                }} />
                <span><strong>{line.number === null ? t("unnumberedOpeningLine") : t("numberedOpeningLine", { number: line.number })}</strong> · {line.moves}</span>
            </label>)}
        </div>}
        <p aria-live="polite" className="text-sm text-gray-600 dark:text-gray-300">
            {failed ? t("openingLinesLoadFailed") : matching === undefined ? t("loadingOpeningLines") :
                valid ? t(matching < count ? "openingLinesTooFew" : "openingLinesMatch", { count: matching }) :
                    t(selection?.mode === "range" ? "openingRangeHelp" : "openingSpecificHelp")}
        </p>
    </fieldset>;
}

export default function NewContestPage() {
    const t = useTranslations("Contest");
    const tCategories = useTranslations("PuzzleCategories");
    const tFun = useTranslations("Fun");
    const tSolo = useTranslations("SoloChess");
    const tMini = useTranslations("MiniGames");
    const tQuiz = useTranslations("VisualQuiz");
    const locale = useLocale();
    const router = useRouter();
    const { data: session } = useSession();
    const [minRating, setMinRating] = useState(CONTEST_DEFAULTS.minRating);
    const [maxRating, setMaxRating] = useState(CONTEST_DEFAULTS.maxRating);
    const [sections, setSections] = useState<ContestSection[]>([{ kind: "puzzle", topic: "", count: CONTEST_DEFAULTS.count }]);
    const [practices, setPractices] = useState<{ id: string; name: string }[]>([]);
    const [minutes, setMinutes] = useState(CONTEST_DEFAULTS.minutes);
    const [tiebreak, setTiebreak] = useState<ContestTiebreak>(CONTEST_DEFAULTS.tiebreak);
    const [past, setPast] = useState<ContestSummary[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const canHost = canHostCompetition(session?.user?.role, session?.user?.clubId);

    useEffect(() => {
        if (!canHost) return;
        listMyContests().then(setPast).catch(() => setPast([]));
    }, [canHost]);

    useEffect(() => {
        if (!canHost) return;
        listContestPractices().then(setPractices).catch(() => setError(t("practiceLoadError")));
    }, [canHost, t]);

    if (!canHost) {
        return <main className="max-w-xl mx-auto p-6">{session && <p>{t("coachOnly")}</p>}</main>;
    }

    function updateSection(index: number, change: Partial<ContestSection>) {
        setSections(previous => previous.map((section, position) => position === index ? { ...section, ...change } : section));
    }

    const total = sections.reduce((sum, section) => sum + section.count, 0);
    const invalid = !validContestSectionCounts(sections) || sections.some(section =>
        (section.kind === "opening" && (!section.topic || !validOpeningSelection(section.openingLines))));
    const hasPuzzles = sections.some(section => section.kind === "puzzle");
    const label = (tag: string) => tCategories.has(tag) ? tCategories(tag) : tag;

    function topics(kind: ActivityKind) {
        if (kind === "opening") return practices.map(practice => ({ value: practice.id, label: practice.name }));
        if (kind === "notation") return NOTATION_LEVELS.map(level => ({ value: String(level), label: t("notationLevel", { level }) }));
        if (kind === "coordinates") return [{ value: "white", label: tFun("asWhite") }, { value: "black", label: tFun("asBlack") }];
        if (kind === "solo") return [{ value: "", label: t("anyTopic") }, ...SOLO_BANDS.map(band => ({ value: band, label: tSolo(`band_${band}`) }))];
        if (kind === "endgame") return [{ value: "", label: t("anyTopic") }, { value: "mate", label: t("mateTask") }, { value: "promote", label: t("promoteTask") }];
        if (kind === "mini") return [{ value: "", label: t("anyTopic") }, ...miniWorlds.map(world => ({ value: world.id, label: tMini(world.id + "Name") }))];
        return [{ value: "", label: t("anyTopic") }];
    }

    async function create() {
        setError(null);
        setBusy(true);
        try {
            const result = await createActivityContest({ minRating, maxRating, tags: [], count: total, minutes, tiebreak }, sections);
            if (result.ok) router.push("/race/" + result.code + "/screen");
            else if (result.reason === "quizShortage") setError(tQuiz("sectionCapacity", { section: result.section, available: result.available }));
            else setError(result.reason === "shortage" ? t("sectionShortage", { section: result.section }) : t("invalidSections"));
        } catch {
            setError(t("createFailed"));
        } finally {
            setBusy(false);
        }
    }

    const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Sofia" });

    return (
        <main className="max-w-3xl mx-auto py-8 px-4 space-y-6">
            <div className="flex flex-wrap justify-between items-center gap-2">
                <h1 className="text-3xl font-bold text-gray-900 dark:text-white">🏆 {t("hostTitle")}</h1>
                <div className="flex flex-wrap gap-4 text-blue-600 dark:text-blue-400">
                    <Link href="/race" className="hover:underline">← {t("back")}</Link>
                    {session?.user?.role === "COACH" && <Link href="/coach/visual-quiz" className="hover:underline">{tQuiz("historyTitle")}</Link>}
                </div>
            </div>
            <p className="text-gray-600 dark:text-gray-300">{t("activityIntro")}</p>

            <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 space-y-6">
                <fieldset className="space-y-3">
                    <legend className="font-bold">{t("sections")}</legend>
                    {sections.map((section, index) => (
                        <div key={index} className="grid items-start gap-3 rounded-lg bg-gray-50 dark:bg-gray-900 p-3 sm:grid-cols-[1fr_1.4fr_6rem_auto]">
                            <label className="space-y-1">
                                <span className="text-sm font-medium">{t("activity")}</span>
                                <select className={fieldClass} value={section.kind} onChange={event => {
                                    const kind = event.target.value as ActivityKind;
                                    updateSection(index, {
                                        kind, tags: [], direction: "write", openingLines: undefined, quizLevel: kind === "quiz" ? "medium" : undefined,
                                        topic: topics(kind)[0]?.value ?? "",
                                        count: kind === "puzzle" || kind === "notation" || kind === "quiz" ? section.count : Math.min(3, section.count),
                                    });
                                }}>
                                    {ACTIVITY_KINDS.map(kind => <option key={kind} value={kind}>{t(`kind_${kind}`)}</option>)}
                                </select>
                            </label>
                            {section.kind === "quiz" ? <div className="min-w-0 sm:col-span-2">
                                <QuizSectionFields fieldClass={fieldClass} section={{ level: section.quizLevel ?? "medium", topic: isVisualQuizTopic(section.topic) ? section.topic : "", count: section.count }}
                                    change={({ level, ...change }) => updateSection(index, { ...change, ...(level ? { quizLevel: level } : {}) })} />
                            </div> : section.kind === "puzzle" ? (
                                <div className="min-w-0 space-y-1">
                                    <p className="text-sm font-medium">{t("topic")}</p>
                                    <details>
                                        <summary className={fieldClass + " cursor-pointer"}>
                                            {section.tags?.length ? t("topicsSelected", { count: section.tags.length }) : t("chooseTopics")}
                                        </summary>
                                        <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-gray-300 dark:border-gray-600 p-3 space-y-3">
                                            <p className="text-sm text-gray-600 dark:text-gray-300">{t("puzzleTopicsHelp")}</p>
                                            {CATEGORY_GROUPS.map(group => <fieldset key={group.key} className="space-y-1">
                                                <legend className="font-medium">{t(group.key)}</legend>
                                                {group.tags.map(tag => <label key={tag} className="flex items-center gap-2 text-sm">
                                                    <input type="checkbox" checked={section.tags?.includes(tag) ?? false} onChange={event => {
                                                        const tags = section.tags ?? [];
                                                        updateSection(index, { tags: event.target.checked ? [...tags, tag] : tags.filter(item => item !== tag) });
                                                    }} />
                                                    {label(tag)}
                                                </label>)}
                                            </fieldset>)}
                                            {!!section.tags?.length && <button type="button" onClick={() => updateSection(index, { tags: [] })}
                                                className="text-sm text-blue-600 dark:text-blue-400">{t("clearCategories")}</button>}
                                        </div>
                                    </details>
                                    {!!section.tags?.length && <p className="text-xs text-gray-600 dark:text-gray-300">
                                        {section.tags.map(label).join(", ")}
                                    </p>}
                                </div>
                            ) : <div className="space-y-2">
                                <label className="block space-y-1">
                                    <span className="text-sm font-medium">{t(section.kind === "coordinates" ? "boardSide" : "topic")}</span>
                                    <select className={fieldClass} value={section.topic} onChange={event => updateSection(index, { topic: event.target.value, openingLines: undefined })}>
                                        {topics(section.kind).length === 0 && <option value="">{t("noPractices")}</option>}
                                        {section.kind === "opening" && !section.topic && topics(section.kind).length > 0 && <option value="">{t("chooseOpening")}</option>}
                                        {topics(section.kind).map(topic => <option key={topic.value} value={topic.value}>{topic.label}</option>)}
                                    </select>
                                </label>
                                {section.kind === "notation" && <label className="block space-y-1">
                                    <span className="text-sm font-medium">{t("notationMode")}</span>
                                    <select className={fieldClass} value={section.direction ?? "write"}
                                        onChange={event => updateSection(index, { direction: event.target.value === "play" ? "play" : "write" })}>
                                        <option value="write">{t("notationWrite")}</option>
                                        <option value="play">{t("notationPlay")}</option>
                                    </select>
                                </label>}
                            </div>}
                            {section.kind !== "quiz" && <label className="space-y-1">
                                <span className="text-sm font-medium">{t("taskCount")}</span>
                                <input className={fieldClass} type="number" min={1} max={40} value={section.count}
                                    onChange={event => updateSection(index, { count: Number(event.target.value) })} />
                            </label>}
                            <button type="button" disabled={sections.length === 1}
                                onClick={() => setSections(previous => previous.filter((_, position) => index !== position))}
                                className="rounded-lg px-3 py-2 text-red-700 dark:text-red-300 disabled:opacity-40 sm:mt-6">
                                {t("removeSection")}
                            </button>
                            {section.kind === "opening" && section.topic && <OpeningLinePicker key={section.topic} practiceId={section.topic}
                                count={section.count} selection={section.openingLines} onChange={openingLines => updateSection(index, { openingLines })} />}
                            {section.kind !== "puzzle" && <p className="sm:col-span-4 text-sm text-gray-600 dark:text-gray-300">
                                {t(section.kind === "notation" ? (section.direction === "play" ? "help_notationPlay" : "help_notationWrite") : `help_${section.kind}`)}
                            </p>}
                        </div>
                    ))}
                    <div className="flex flex-wrap items-center gap-3">
                        <button type="button" disabled={sections.length >= MAX_ACTIVITY_SECTIONS} onClick={() => setSections(previous => [...previous, previous.some(section => section.kind === "quiz")
                            ? { kind: "quiz", quizLevel: "medium", topic: "", count: 4 } : { kind: "puzzle", topic: "", count: 3 }])}
                            className="rounded-lg bg-blue-50 dark:bg-blue-900/40 px-4 py-2 font-medium text-blue-700 dark:text-blue-200 disabled:opacity-40">
                            + {t("addSection")}
                        </button>
                        <p className="text-sm text-gray-600 dark:text-gray-300">{t("totalTasks", { total })}</p>
                    </div>
                </fieldset>

                {hasPuzzles && <fieldset className="space-y-2">
                    <legend className="font-bold">{t("rating")}</legend>
                    <div className="flex items-center gap-3">
                        <label className="flex-1 space-y-1"><span className="text-sm text-gray-500">{t("ratingFrom")}</span>
                            <input type="number" inputMode="numeric" min={CONTEST_LIMITS.minRating} max={CONTEST_LIMITS.maxRating} step={50} value={minRating}
                                onChange={e => setMinRating(Number(e.target.value))} className={fieldClass} /></label>
                        <span className="pt-6">–</span>
                        <label className="flex-1 space-y-1"><span className="text-sm text-gray-500">{t("ratingTo")}</span>
                            <input type="number" inputMode="numeric" min={CONTEST_LIMITS.minRating} max={CONTEST_LIMITS.maxRating} step={50} value={maxRating}
                                onChange={e => setMaxRating(Number(e.target.value))} className={fieldClass} /></label>
                    </div>
                </fieldset>}

                <label className="block space-y-1 max-w-xs"><span className="font-bold">{t("minutes")}</span>
                    <input type="number" inputMode="numeric" min={CONTEST_LIMITS.minMinutes} max={CONTEST_LIMITS.maxMinutes} value={minutes}
                        onChange={event => setMinutes(Number(event.target.value))} className={fieldClass} />
                </label>

                <fieldset className="space-y-2">
                    <legend className="font-bold">{t("tiebreak")}</legend>
                    <p className="text-sm text-gray-500 dark:text-gray-400">{t("tiebreakHelp")}</p>
                    {(["TIME", "TRIES"] as const).map(option => (
                        <label key={option} className="flex items-start gap-2 cursor-pointer">
                            <input type="radio" name="tiebreak" checked={tiebreak === option} onChange={() => setTiebreak(option)} className="mt-1" />
                            <span>{option === "TIME" ? t("tiebreakTime") : t("tiebreakTries")}</span>
                        </label>
                    ))}
                </fieldset>

                <p className="text-sm text-gray-500 dark:text-gray-400">{t("hostHelp")}</p>
                <button type="button" onClick={create} disabled={busy || invalid || minutes < 1 || minutes > 90} className="w-full py-3 rounded-lg bg-green-600 text-white text-lg font-bold hover:bg-green-700 disabled:opacity-50">
                    {busy ? t("creating") : t("create")}
                </button>
                {error && <p className="text-red-600 dark:text-red-400">{error}</p>}
            </div>

            {past.length > 0 && (
                <section className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 space-y-3">
                    <h2 className="text-lg font-bold">{t("pastContests")}</h2>
                    <ul className="divide-y divide-gray-100 dark:divide-gray-700">
                        {past.map(contest => (
                            <li key={contest.id} className="py-2 flex flex-wrap justify-between gap-2">
                                <span>{date.format(new Date(contest.createdAt))} · {t(`kind_${contest.kind}`)} · {t("pastSummary", { puzzles: contest.puzzleCount, contestants: contest.contestants })}</span>
                                {contest.finished
                                    ? <Link href={`/race/contest/${contest.id}`} className="text-blue-600 dark:text-blue-400 hover:underline">{t("openResults")} →</Link>
                                    : <Link href={`/race/${contest.code}/screen`} className="text-blue-600 dark:text-blue-400 hover:underline">{t("openScreen", { code: contest.code })} →</Link>}
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </main>
    );
}

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { createAssignment, updateAssignment, type AssignmentInput } from "@/app/actions/assignments";
import { Link } from "@/i18n/navigation";
import { HOMEWORK_ACTIVITIES, isHomeworkActivity } from "@/lib/assignments";
import { CURRICULUM } from "@/lib/curriculum";
import { DEFAULT_QUIZ_LENGTH, isQuizSection, isVisualQuizLevel, isVisualQuizTag, MAX_QUIZ_SECTIONS, MIXED_QUIZ_TAG, quizQuestionCount, type QuizSection } from "@/lib/visualQuizLevels";
import QuizSectionFields from "@/components/QuizSectionFields";

interface AssignmentFormProps {
    students: { id: string; name: string | null }[];
    practices: { id: string; name: string }[];
    tags: string[];
    defaultDueOn: string;
    minDueOn: string;
    // On a student's profile: homework only for that student, optionally pre-filled from a suggestion.
    fixedStudentId?: string;
    initial?: Partial<Pick<AssignmentInput, "kind" | "practiceId" | "tag" | "target" | "note" | "quizSections">>;
    initialData?: AssignmentInput & { id: string };
}

const DEFAULT_TARGET: Record<AssignmentInput["kind"], number> = { PRACTICE: 5, PUZZLE_THEME: 10, LEVEL: 1, ACTIVITY: 3 };

const fieldClass = "w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-2 text-sm";

export default function AssignmentForm({ students, practices, tags, defaultDueOn, minDueOn, fixedStudentId, initialData, initial = initialData }: AssignmentFormProps) {
    const t = useTranslations("CoachHomework");
    const tCategories = useTranslations("PuzzleCategories");
    const tLevels = useTranslations("Levels");
    const tQuiz = useTranslations("VisualQuiz");
    const router = useRouter();
    const locale = useLocale();
    const [pending, startTransition] = useTransition();
    const [error, setError] = useState<string | null>(null);
    const [saved, setSaved] = useState(false);
    const [kind, setKind] = useState<AssignmentInput["kind"]>(initial?.kind ?? "PRACTICE");
    const [studentId, setStudentId] = useState(initialData?.studentId ?? fixedStudentId ?? "");
    const [practiceId, setPracticeId] = useState(initial?.practiceId ?? practices[0]?.id ?? "");
    const [tag, setTag] = useState(initial?.kind === "PUZZLE_THEME" && initial.tag ? initial.tag : tags[0] ?? "");
    const oldQuizLevel = initial?.kind === "ACTIVITY" ? initial.tag?.split(":")[1] : undefined;
    const legacyLevel = isVisualQuizTag(initial?.tag) && isVisualQuizLevel(oldQuizLevel) ? oldQuizLevel : undefined;
    const [activity, setActivity] = useState(isHomeworkActivity(initial?.tag) && initial?.kind === "ACTIVITY" ? isVisualQuizTag(initial.tag) ? MIXED_QUIZ_TAG : initial.tag : "STREAK");
    const [quizSections, setQuizSections] = useState<QuizSection[]>(initial?.quizSections ?? [{ level: legacyLevel ?? "medium", topic: "", count: DEFAULT_QUIZ_LENGTH }]);
    const [levelId, setLevelId] = useState(initial?.kind === "LEVEL" && initial.tag ? initial.tag : CURRICULUM[0].id);
    const [target, setTarget] = useState(initial?.target ?? DEFAULT_TARGET[initial?.kind ?? "PRACTICE"]);
    const [dueOn, setDueOn] = useState(initialData?.dueOn ?? defaultDueOn);
    const [note, setNote] = useState(initial?.note ?? "");
    const chooseKind = (next: AssignmentInput["kind"]) => { setKind(next); setTarget(DEFAULT_TARGET[next]); };
    const visualQuiz = kind === "ACTIVITY" && isVisualQuizTag(activity);

    function submit(event: React.FormEvent) {
        event.preventDefault();
        setError(null);
        setSaved(false);
        startTransition(async () => {
            try {
                const keepLegacy = legacyLevel && quizSections.length === 1 && quizSections[0].level === legacyLevel &&
                    quizSections[0].topic === "" && quizSections[0].count === DEFAULT_QUIZ_LENGTH;
                const activityTag = visualQuiz && keepLegacy ? `quiz:${legacyLevel}` : activity;
                const input = { studentId: studentId || null, kind, practiceId, tag: kind === "LEVEL" ? levelId : kind === "ACTIVITY" ? activityTag : tag,
                    target: visualQuiz ? 1 : target, dueOn, note, ...(visualQuiz && !keepLegacy ? { quizSections } : {}) };
                const result = initialData ? await updateAssignment(initialData.id, input) : await createAssignment(input);
                if (result?.shortage) {
                    setError(tQuiz("sectionCapacity", result.shortage));
                    return;
                }
                if (initialData) {
                    router.push(`/${locale}/coach/assignments`);
                    router.refresh();
                    return;
                }
                setNote("");
                setSaved(true);
                router.refresh();
            } catch (err) {
                setError(err instanceof Error ? err.message : String(err));
            }
        });
    }

    return (
        <form onSubmit={submit} className="bg-white dark:bg-gray-800 shadow rounded-lg p-4 sm:p-6 space-y-4">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white">{t(initialData ? "editHomework" : "newHomework")}</h2>
            {initialData && <p className="text-sm text-gray-500 dark:text-gray-400">{t("editProgressHint")}</p>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {!fixedStudentId && (
                    <label className="space-y-1 text-sm font-medium">
                        <span>{t("forWhom")}</span>
                        <select value={studentId} onChange={e => setStudentId(e.target.value)} className={fieldClass}>
                            <option value="">{t("allStudents")}</option>
                            {students.map(student => <option key={student.id} value={student.id}>{student.name ?? "?"}</option>)}
                        </select>
                    </label>
                )}

                <fieldset className="space-y-1 text-sm font-medium">
                    <legend>{t("type")}</legend>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 pt-2">
                        <label className="flex items-center gap-2">
                            <input type="radio" checked={kind === "PRACTICE"} onChange={() => chooseKind("PRACTICE")} />
                            {t("kindPractice")}
                        </label>
                        <label className="flex items-center gap-2">
                            <input type="radio" checked={kind === "PUZZLE_THEME"} onChange={() => chooseKind("PUZZLE_THEME")} />
                            {t("kindPuzzles")}
                        </label>
                        <label className="flex items-center gap-2">
                            <input type="radio" checked={kind === "LEVEL"} onChange={() => chooseKind("LEVEL")} />
                            {t("kindLevel")}
                        </label>
                        <label className="flex items-center gap-2">
                            <input type="radio" checked={kind === "ACTIVITY"} onChange={() => chooseKind("ACTIVITY")} />
                            {t("kindActivity")}
                        </label>
                    </div>
                </fieldset>

                {kind === "PRACTICE" ? (
                    <label className="space-y-1 text-sm font-medium">
                        <span>{t("practice")}</span>
                        <select value={practiceId} onChange={e => setPracticeId(e.target.value)} className={fieldClass} required>
                            {practices.map(practice => <option key={practice.id} value={practice.id}>{practice.name}</option>)}
                        </select>
                    </label>
                ) : kind === "LEVEL" ? (
                    <label className="space-y-1 text-sm font-medium">
                        <span>{t("level")}</span>
                        <select value={levelId} onChange={e => setLevelId(e.target.value)} className={fieldClass} required>
                            {CURRICULUM.map(level => (
                                <option key={level.id} value={level.id}>
                                    {tLevels("levelName", { group: tLevels(`group_${level.group}`), number: level.number })} — {tLevels(`topic_${level.id}`)}
                                </option>
                            ))}
                        </select>
                    </label>
                ) : kind === "ACTIVITY" ? (
                    <label className="space-y-1 text-sm font-medium">
                        <span>{t("activity")}</span>
                        <select value={activity} onChange={e => { if (isHomeworkActivity(e.target.value)) setActivity(e.target.value); }} className={fieldClass}>
                            {Object.keys(HOMEWORK_ACTIVITIES).filter(item => !isVisualQuizTag(item)).map(item => <option key={item} value={item}>{t(`activity_${item}`)}</option>)}
                            <option value={MIXED_QUIZ_TAG}>{t("visualQuiz")}</option>
                        </select>
                    </label>
                ) : (
                    <label className="space-y-1 text-sm font-medium">
                        <span>{t("theme")}</span>
                        <select value={tag} onChange={e => setTag(e.target.value)} className={fieldClass} required>
                            {tags.map(item => <option key={item} value={item}>{tCategories.has(item) ? tCategories(item) : item}</option>)}
                        </select>
                    </label>
                )}

                {visualQuiz && <fieldset className="space-y-3 sm:col-span-2">
                    <legend className="font-semibold">{tQuiz("sections")}</legend>
                    <p className="text-sm text-slate-600 dark:text-slate-300">{tQuiz("mixHelp")}</p>
                    {quizSections.map((section, index) => <div key={index} className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                        <QuizSectionFields section={section} fieldClass={fieldClass} change={change => {
                            setQuizSections(previous => previous.map((item, position) => position === index ? { ...item, ...change } : item));
                        }} />
                        {quizSections.length > 1 && <button type="button" className="text-sm text-red-700 dark:text-red-300" onClick={() => {
                            setQuizSections(previous => previous.filter((_, position) => position !== index));
                        }}>{tQuiz("removeSection", { section: index + 1 })}</button>}
                    </div>)}
                    <div className="flex flex-wrap items-center gap-3">
                        <button type="button" disabled={quizSections.length >= MAX_QUIZ_SECTIONS} className="rounded bg-indigo-50 px-3 py-2 text-sm text-indigo-800 disabled:opacity-50 dark:bg-indigo-950 dark:text-indigo-200"
                            onClick={() => setQuizSections(previous => [...previous, { level: "medium", topic: "", count: 4 }])}>{tQuiz("addSection")}</button>
                        <p className="text-sm">{tQuiz("totalQuestions", { count: quizQuestionCount(quizSections) })}</p>
                    </div>
                </fieldset>}

                {kind !== "LEVEL" && !visualQuiz && (
                    <label className="space-y-1 text-sm font-medium">
                        <span>{kind === "PRACTICE" ? t("targetLines") : kind === "ACTIVITY" ? t("targetSessions") : t("targetPuzzles")}</span>
                        <input type="number" min={1} max={50} value={target} onChange={e => setTarget(Number(e.target.value))} className={fieldClass} required />
                    </label>
                )}

                <label className="space-y-1 text-sm font-medium">
                    <span>{t("dueOn")}</span>
                    <input type="date" min={initialData ? undefined : minDueOn} value={dueOn} onChange={e => setDueOn(e.target.value)} className={fieldClass} required />
                </label>

                <label className="space-y-1 text-sm font-medium sm:col-span-2">
                    <span>{t("note")}</span>
                    <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} maxLength={300} placeholder={t("notePlaceholder")} className={fieldClass} />
                </label>
            </div>

            {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
            {saved && <p className="text-sm text-green-700 dark:text-green-400">{t("saved")}</p>}

            <button type="submit" disabled={pending || (visualQuiz && !quizSections.every(isQuizSection))} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 disabled:opacity-50">
                {pending ? t("saving") : t(initialData ? "saveChanges" : "assign")}
            </button>
            {initialData && <Link href="/coach/assignments" className="ml-4 text-sm text-blue-600 dark:text-blue-400">{t("cancel")}</Link>}
        </form>
    );
}

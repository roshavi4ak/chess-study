"use client";

import { useTranslations } from "next-intl";
import { isVisualQuizLevel, isVisualQuizTopic, VISUAL_QUIZ_LEVELS, VISUAL_QUIZ_TOPICS, type QuizSection } from "@/lib/visualQuizLevels";

export default function QuizSectionFields({ section, change, fieldClass }: { section: QuizSection; change: (change: Partial<QuizSection>) => void; fieldClass: string }) {
    const t = useTranslations("VisualQuiz");
    return <div className="grid gap-3 sm:grid-cols-[1fr_1.5fr_minmax(5rem,0.65fr)]">
        <label className="block min-w-0 space-y-1">
            <span className="text-sm font-medium">{t("difficulty")}</span>
            <select className={fieldClass} value={section.level} onChange={event => {
                if (isVisualQuizLevel(event.target.value)) change({ level: event.target.value });
            }}>
                {VISUAL_QUIZ_LEVELS.map(level => <option key={level} value={level}>{t(`level_${level}`)}</option>)}
            </select>
        </label>
        <label className="block min-w-0 space-y-1">
            <span className="text-sm font-medium">{t("topic")}</span>
            <select className={fieldClass} value={section.topic} onChange={event => {
                if (event.target.value === "" || isVisualQuizTopic(event.target.value)) change({ topic: event.target.value });
            }}>
                <option value="">{t("mixedTopics")}</option>
                {VISUAL_QUIZ_TOPICS.map(topic => <option key={topic} value={topic}>{t(`topic_${topic}`)}</option>)}
            </select>
        </label>
        <label className="block min-w-0 space-y-1">
            <span className="text-sm font-medium">{t("count")}</span>
            <input type="number" min={1} step={1} inputMode="numeric" required className={fieldClass} value={section.count || ""}
                onChange={event => change({ count: Number(event.target.value) })} />
        </label>
    </div>;
}

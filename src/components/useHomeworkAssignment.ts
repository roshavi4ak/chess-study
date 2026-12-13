import { useTranslations } from "next-intl";
import { homeworkActivityHref, isHomeworkActivity, type AssignmentRecord } from "@/lib/assignments";
import { findCurriculumLevel } from "@/lib/curriculum";
import { quizQuestionCount } from "@/lib/visualQuizLevels";

export function useHomeworkAssignment() {
    const t = useTranslations("Mission");
    const tCategories = useTranslations("PuzzleCategories");
    const tLevels = useTranslations("Levels");
    const tHomework = useTranslations("CoachHomework");
    const tStudent = useTranslations("StudentHomework");

    return (item: AssignmentRecord) => {
        switch (item.kind) {
            case "PRACTICE":
                return {
                    title: t("homeworkPractice", { count: item.target, practice: item.practiceName ?? tHomework("kindPractice") }),
                    href: item.practiceId ? `/practices/${item.practiceId}` : null,
                };
            case "LEVEL": {
                const level = item.tag ? findCurriculumLevel(item.tag) : undefined;
                return {
                    title: level ? t("homeworkLevel", { level: tLevels("levelName", { group: tLevels(`group_${level.group}`), number: level.number }) }) : tStudent("kind_LEVEL"),
                    href: "/levels",
                };
            }
            case "ACTIVITY":
                return {
                    title: item.quizMix ? tHomework("quizGoal", { count: quizQuestionCount(item.quizMix.sections) })
                        : isHomeworkActivity(item.tag) ? tHomework("activityGoal", { count: item.target, activity: tHomework(`activity_${item.tag}`) }) : tHomework("kindActivity"),
                    href: isHomeworkActivity(item.tag) ? homeworkActivityHref(item.tag, item.id) : null,
                };
            case "PUZZLE_THEME":
                return {
                    title: t("homeworkPuzzles", { count: item.target, theme: item.tag && tCategories.has(item.tag) ? tCategories(item.tag) : item.tag ?? "" }),
                    href: item.tag ? `/puzzles/play?tag=${encodeURIComponent(item.tag)}` : "/puzzles/play",
                };
        }
    };
}

"use client";

import { useTranslations } from "next-intl";
import JoinClubForm from "@/components/JoinClubForm";

// Children can add another club without leaving their existing clubs.
export default function JoinClubCard({ intro }: { intro?: string }) {
    const t = useTranslations("Clubs");
    return (
        <section className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 rounded-lg p-4 sm:p-6 space-y-3">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">{t("joinTitle")}</h2>
            <p className="text-sm text-gray-600 dark:text-gray-300">{intro ?? t("joinIntro")}</p>
            <JoinClubForm />
        </section>
    );
}

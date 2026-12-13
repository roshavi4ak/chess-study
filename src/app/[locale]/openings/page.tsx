"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { useTranslations } from "next-intl";
import { useSession } from "next-auth/react";
import { Link } from "@/i18n/navigation";
import OpeningCard from "@/components/OpeningCard";
import PracticeCatalog from "@/components/PracticeCatalog";

type OpeningSummary = ComponentProps<typeof OpeningCard>["opening"] & { createdBy: string };

export default function OpeningsPage() {
    const t = useTranslations("Openings");
    const common = useTranslations("Common");
    const lessons = useTranslations("LogicalChess");
    const { data: session } = useSession();
    const [openings, setOpenings] = useState<OpeningSummary[] | "error" | null>(null);

    useEffect(() => {
        const request = new AbortController();
        async function load() {
            try {
                const response = await fetch("/api/openings", { signal: request.signal });
                const next = response.ok ? await response.json() as OpeningSummary[] : "error";
                if (!request.signal.aborted) setOpenings(next);
            } catch {
                if (!request.signal.aborted) setOpenings("error");
            }
        }
        void load();
        return () => request.abort();
    }, []);

    return (
        <main className="mx-auto max-w-7xl space-y-10 px-4 py-6 sm:px-6 lg:px-8">
            <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="text-3xl font-bold">{t("title")}</h1>
                    <div className="flex flex-wrap gap-2">
                        <Link href="/fun/logical-chess" className="rounded-md bg-blue-50 px-4 py-2 font-medium text-blue-800 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-200">
                            {lessons("title")}
                        </Link>
                        {session?.user?.role === "COACH" && (
                            <Link href="/openings/create" className="rounded-md bg-green-700 px-4 py-2 text-white hover:bg-green-800">
                                {t("createOpening")}
                            </Link>
                        )}
                    </div>
                </div>
                {openings === null ? (
                    <div aria-busy="true" className="h-28 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />
                ) : openings === "error" ? (
                    <p role="alert" className="text-red-700 dark:text-red-300">{common("tryAgainLater", { name: t("title").toLowerCase() })}</p>
                ) : openings.length ? (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {openings.map(opening => (
                            <OpeningCard key={opening.id} opening={opening} isCreator={session?.user?.id === opening.createdBy} />
                        ))}
                    </div>
                ) : (
                    <p className="text-gray-600 dark:text-gray-400">{t("noOpeningsFound")}</p>
                )}
            </section>
            <PracticeCatalog embedded />
        </main>
    );
}

"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import PracticeCard from "./PracticeCard";
import SharedLinkSignIn from "./SharedLinkSignIn";

type PracticeSummary = ComponentProps<typeof PracticeCard>["practice"] & { createdBy: string };

function PracticeList({ userId }: { userId: string }) {
    const t = useTranslations("Openings");
    const common = useTranslations("Common");
    const [result, setResult] = useState<PracticeSummary[] | "signed-out" | "error" | null>(null);

    useEffect(() => {
        const request = new AbortController();
        async function load() {
            try {
                const response = await fetch("/api/practices", { signal: request.signal });
                const next = response.status === 401 ? "signed-out" : response.ok ? await response.json() as PracticeSummary[] : "error";
                if (!request.signal.aborted) setResult(next);
            } catch {
                if (!request.signal.aborted) setResult("error");
            }
        }
        void load();
        return () => request.abort();
    }, []);

    if (result === null) return <div aria-busy="true" className="h-28 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />;
    if (result === "signed-out") return <SharedLinkSignIn message={t("signInToPractice")} />;
    if (result === "error") return <p role="alert" className="text-red-700 dark:text-red-300">{common("tryAgainLater", { name: t("practiceOpenings").toLowerCase() })}</p>;
    if (!result.length) return <p className="text-gray-600 dark:text-gray-400">{t("noPracticesFound")}</p>;

    return (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {result.map(practice => <PracticeCard key={practice.id} practice={practice} isCreator={userId === practice.createdBy} />)}
        </div>
    );
}

export default function PracticeCatalog({ embedded = false }: { embedded?: boolean }) {
    const t = useTranslations("Openings");
    const { data: session, status } = useSession();
    const userId = session?.user?.id;
    const Heading = embedded ? "h2" : "h1";

    return (
        <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <Heading className={embedded ? "text-2xl font-bold" : "text-3xl font-bold"}>{t("practiceOpenings")}</Heading>
                    {embedded && <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{t("practiceOpeningsDesc")}</p>}
                </div>
                {session?.user?.role === "COACH" && (
                    <Link href="/practices/create" className="rounded-md bg-purple-600 px-4 py-2 text-white hover:bg-purple-700">
                        {t("createPractice")}
                    </Link>
                )}
            </div>
            {status === "loading" ? (
                <div aria-busy="true" className="h-28 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />
            ) : userId ? (
                <PracticeList key={userId} userId={userId} />
            ) : (
                <SharedLinkSignIn message={t("signInToPractice")} />
            )}
        </section>
    );
}

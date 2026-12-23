import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getAdminOverview } from "@/app/actions/clubs";
import { getViewer, isSiteAdmin } from "@/lib/clubAccess";
import { Link } from "@/i18n/navigation";
import ClubAdmin from "@/components/ClubAdmin";

// Site admin only: create clubs and appoint each club's coaches.
export default async function ClubAdminPage({ searchParams }: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const viewer = await getViewer();
    if (!isSiteAdmin(viewer?.lichessId)) redirect("/dashboard");

    const { q, role, club, sort } = await searchParams;
    const [t, family, overview] = await Promise.all([
        getTranslations("Clubs"),
        getTranslations("Family"),
        getAdminOverview(typeof q === "string" ? q : "", {
            role: typeof role === "string" ? role : undefined,
            club: typeof club === "string" ? club : undefined,
            sort: typeof sort === "string" ? sort : undefined,
        }),
    ]);

    return (
        <main className="max-w-4xl mx-auto py-6 px-4 sm:px-6 space-y-6">
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">{t("adminTitle")}</h1>
            <p className="text-gray-600 dark:text-gray-300">{t("adminIntro")}</p>
            <Link href="/admin/family" className="inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-semibold text-indigo-700 dark:text-indigo-300">
                {family("adminTitle")}
            </Link>
            <ClubAdmin overview={overview} />
        </main>
    );
}

import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getAdminOverview } from "@/app/actions/clubs";
import { getViewer, isSiteAdmin } from "@/lib/clubAccess";
import ClubAdmin from "@/components/ClubAdmin";

// Site admin only: create clubs and appoint each club's coaches.
export default async function ClubAdminPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
    const viewer = await getViewer();
    if (!isSiteAdmin(viewer?.lichessId)) redirect("/dashboard");

    const { q } = await searchParams;
    const [t, overview] = await Promise.all([getTranslations("Clubs"), getAdminOverview(typeof q === "string" ? q : "")]);

    return (
        <main className="max-w-4xl mx-auto py-6 px-4 sm:px-6 space-y-6">
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">{t("adminTitle")}</h1>
            <p className="text-gray-600 dark:text-gray-300">{t("adminIntro")}</p>
            <ClubAdmin overview={overview} />
        </main>
    );
}

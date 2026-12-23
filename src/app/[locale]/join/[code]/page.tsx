import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { prisma } from "@/lib/db";
import { getViewer } from "@/lib/clubAccess";
import { normalizeJoinCode } from "@/lib/clubCodes";
import JoinClubForm from "@/components/JoinClubForm";
import SignInButton from "@/components/SignInButton";

// The invite link a coach shares with their club's children.
export default async function JoinClubPage({ params }: { params: Promise<{ code: string; locale: string }> }) {
    const { code: rawCode, locale } = await params;
    const code = normalizeJoinCode(decodeURIComponent(rawCode));
    const [t, viewer, club] = await Promise.all([
        getTranslations("Clubs"),
        getViewer(),
        code ? prisma.club.findUnique({ where: { joinCode: code }, select: { id: true, name: true } }) : null,
    ]);

    return (
        <main className="max-w-lg mx-auto py-12 px-4 space-y-6 text-center">
            {!club || !code ? (
                <p className="text-gray-700 dark:text-gray-300">{t("inviteNotFound")}</p>
            ) : (
                <>
                    <h1 className="text-3xl font-bold text-gray-900 dark:text-white">{t("inviteTitle", { club: club.name })}</h1>
                    {!viewer ? (
                        <SignInButton callbackUrl={`/${locale}/join/${code}`} label={t("signInToJoin")} />
                    ) : viewer.clubIds.includes(club.id) ? (
                        <p className="text-gray-700 dark:text-gray-300">{t("alreadyMember", { club: club.name })}</p>
                    ) : viewer.role !== "STUDENT" ? (
                        <p className="text-gray-700 dark:text-gray-300">{t(viewer.role === "PARENT" ? "parentCannotJoin" : "coachCannotJoin")}</p>
                    ) : (
                        <div className="space-y-3 flex flex-col items-center">
                            <p className="text-sm text-gray-600 dark:text-gray-300">{t("joiningKeepsClubs")}</p>
                            <JoinClubForm code={code} clubName={club.name} />
                        </div>
                    )}
                </>
            )}
            {viewer && <Link href="/dashboard" className="inline-block text-blue-600 dark:text-blue-400 hover:underline">{t("goToDashboard")} →</Link>}
        </main>
    );
}

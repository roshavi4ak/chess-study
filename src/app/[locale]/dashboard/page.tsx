"use client";

import { useSession } from "next-auth/react";
import { useRouter, useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import AvatarPicker from "@/components/AvatarPicker";
import ContinuePath from "@/components/ContinuePath";
import DailyMission from "@/components/DailyMission";
import type { MissionView } from "@/app/actions/mission";
import CardsSummary from "@/components/CardsSummary";
import LevelSummary from "@/components/LevelSummary";
import LeagueSummary from "@/components/LeagueSummary";
import ClubChallengeSummary from "@/components/ClubChallengeSummary";
import JoinClubCard from "@/components/JoinClubCard";
import { Link } from "@/i18n/navigation";
import { isClubPlayer } from "@/lib/accountRoles";

export default function Dashboard() {
    const { data: session, status } = useSession();
    const router = useRouter();
    const params = useParams();
    const locale = params.locale as string;
    const t = useTranslations("Dashboard");
    const tRole = useTranslations("Role");
    const [mission, setMission] = useState<MissionView | null | undefined>(undefined);

    useEffect(() => {
        if (status === 'unauthenticated') {
            router.push(`/${locale}`);
        }
    }, [status, locale, router]);

    if (status === 'loading' || !session?.user) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-gray-50 dark:bg-gray-950">
                <div className="relative">
                    <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-blue-600"></div>
                </div>
            </div>
        );
    }

    const roleKey = session.user.role.toLowerCase() as "coach" | "student" | "parent";

    return (
        <main className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
            <div className="px-4 sm:px-0">
                <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
                    {t("title")}
                </h1>
                <div className="mt-4 max-w-2xl space-y-6 sm:mt-6">
                    <ContinuePath mission={mission} />
                    <DailyMission showHomeworkLink={isClubPlayer(session.user.role)} onLoad={setMission} />
                </div>
                <div className="mt-6">
                    <p className="text-lg text-gray-700 dark:text-gray-300">
                        {t("welcomeBack")}, {session.user?.name}!
                    </p>
                    <p className="text-md text-gray-500 dark:text-gray-400 mt-2">
                        {t("role")}: <span className="font-semibold">{session.user.teacherRequested ? tRole("teacherPending") : tRole(roleKey)}</span>
                    </p>

                    <div className="mt-6">
                        <AvatarPicker currentImage={session.user.image || null} />
                    </div>
                </div>

                <div className="mt-8 max-w-2xl space-y-4">
                    {session.user.role === "STUDENT" && <JoinClubCard />}
                    <LevelSummary />
                    <ClubChallengeSummary />
                    {session.user.id && <LeagueSummary userId={session.user.id} />}
                    {session.user.id && <CardsSummary userId={session.user.id} />}
                </div>

                <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {/* Cards for features */}
                    <div className="bg-white dark:bg-gray-800 overflow-hidden shadow rounded-lg">
                        <div className="px-4 py-5 sm:p-6">
                            <h3 className="text-lg font-medium leading-6 text-gray-900 dark:text-white">
                                {t("dailyPuzzle")}
                            </h3>
                            <div className="mt-2 max-w-xl text-sm text-gray-500 dark:text-gray-400">
                                <p>{t("dailyPuzzleDesc")}</p>
                            </div>
                            <div className="mt-5">
                                <Link href="/puzzles" className="text-blue-600 hover:text-blue-500 font-medium">
                                    {t("goToPuzzles")} &rarr;
                                </Link>
                            </div>
                        </div>
                    </div>

                    <div className="bg-white dark:bg-gray-800 overflow-hidden shadow rounded-lg">
                        <div className="px-4 py-5 sm:p-6">
                            <h3 className="text-lg font-medium leading-6 text-gray-900 dark:text-white">
                                {t("studyOpenings")}
                            </h3>
                            <div className="mt-2 max-w-xl text-sm text-gray-500 dark:text-gray-400">
                                <p>{t("studyOpeningsDesc")}</p>
                            </div>
                            <div className="mt-5">
                                <Link href="/openings" className="text-blue-600 hover:text-blue-500 font-medium">
                                    {t("goToOpenings")} &rarr;
                                </Link>
                            </div>
                        </div>
                    </div>

                    <div className="bg-white dark:bg-gray-800 overflow-hidden shadow rounded-lg">
                        <div className="px-4 py-5 sm:p-6">
                            <h3 className="text-lg font-medium leading-6 text-gray-900 dark:text-white">
                                {t("playChess")}
                            </h3>
                            <div className="mt-2 max-w-xl text-sm text-gray-500 dark:text-gray-400">
                                <p>{t("playChessDesc")}</p>
                            </div>
                            <div className="mt-5">
                                <Link href="/play" className="text-blue-600 hover:text-blue-500 font-medium">
                                    {t("playNow")} &rarr;
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </main>
    );
}


"use client";

import { useState, useTransition } from "react";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { switchActiveClub } from "@/app/actions/clubs";

export default function ClubSwitcher() {
    const { data: session, update } = useSession();
    const t = useTranslations("Clubs");
    const router = useRouter();
    const pathname = usePathname();
    const [pending, startTransition] = useTransition();
    const [error, setError] = useState(false);
    const clubs = session?.user?.clubs ?? [];
    if (!clubs.length) return null;

    return <div className="border-t border-gray-100 dark:border-gray-800">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-2 sm:px-6 lg:px-8">
            <label className="flex min-w-0 items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
                <span className="shrink-0">{t("activeClub")}</span>
                <select aria-label={t("activeClub")} value={session?.user?.clubId ?? ""} disabled={pending || clubs.length < 2}
                    className="min-w-0 max-w-56 rounded-lg border border-gray-300 bg-white px-2 py-1 dark:border-gray-600 dark:bg-gray-900"
                    onChange={event => {
                        const clubId = event.target.value;
                        setError(false);
                        startTransition(async () => {
                            try {
                                await switchActiveClub(clubId);
                                await update();
                                // An open child or edit form may not belong to the newly selected club.
                                if (pathname.startsWith("/coach")) router.replace("/coach/dashboard");
                                router.refresh();
                            } catch { setError(true); }
                        });
                    }}>
                    {clubs.map(club => <option key={club.id} value={club.id}>{club.name}</option>)}
                </select>
            </label>
            {pending && <span role="status" className="text-xs text-gray-500">{t("switching")}</span>}
            {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{t("error")}</p>}
        </div>
    </div>;
}

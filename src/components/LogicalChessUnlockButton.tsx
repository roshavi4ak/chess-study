"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { setLogicalChessUnlock } from "@/app/actions/logicalChess";

export default function LogicalChessUnlockButton({ clubId, gameId, unlocked, gameTitle }: {
    clubId: string;
    gameId: string;
    unlocked: boolean;
    gameTitle: string;
}) {
    const t = useTranslations("LogicalChess");
    const [pending, startTransition] = useTransition();
    const [error, setError] = useState(false);
    const label = unlocked ? t("lockGame") : t("unlockGame");

    function update() {
        setError(false);
        startTransition(async () => {
            try {
                setError(!(await setLogicalChessUnlock(clubId, gameId, !unlocked)));
            } catch {
                setError(true);
            }
        });
    }

    return (
        <div className="space-y-2">
            <button type="button" disabled={pending} onClick={update}
                aria-label={unlocked ? t("lockNamedGame", { game: gameTitle }) : t("unlockNamedGame", { game: gameTitle })}
                className="rounded-lg border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-50 dark:border-blue-800 dark:text-blue-200 dark:hover:bg-blue-950">
                {pending ? t("savingAccess") : label}
            </button>
            {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{t("accessError")}</p>}
        </div>
    );
}

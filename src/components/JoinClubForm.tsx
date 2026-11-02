"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { Users } from "lucide-react";
import { joinClub } from "@/app/actions/clubs";

// With `code` (an invite link) it is a single button; otherwise the child types the code their coach gave them.
export default function JoinClubForm({ code, clubName }: { code?: string; clubName?: string }) {
    const t = useTranslations("Clubs");
    const router = useRouter();
    const { update } = useSession();
    const [typed, setTyped] = useState("");
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
    const [pending, startTransition] = useTransition();

    function submit(value: string) {
        setMessage(null);
        startTransition(async () => {
            try {
                const result = await joinClub(value);
                if (result.ok) {
                    setMessage({ ok: true, text: t("joined", { club: result.clubName }) });
                    // The session carries the club, so refresh it before the boards reload.
                    await update();
                    router.refresh();
                } else {
                    setMessage({ ok: false, text: t(result.reason === "coach" ? "coachCannotJoin" : result.reason === "signIn" ? "signInToJoin" : "notFound") });
                }
            } catch {
                setMessage({ ok: false, text: t("error") });
            }
        });
    }

    return (
        <div className="space-y-3">
            {code ? (
                <button type="button" disabled={pending} onClick={() => submit(code)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 disabled:opacity-50">
                    <Users className="h-4 w-4" aria-hidden="true" />{pending ? t("joining") : t("joinClub", { club: clubName ?? "" })}
                </button>
            ) : (
                <form className="flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); if (typed.trim()) submit(typed); }}>
                    <label className="sr-only" htmlFor="club-code">{t("codeLabel")}</label>
                    <input id="club-code" value={typed} onChange={event => setTyped(event.target.value)} placeholder={t("codePlaceholder")} autoComplete="off" spellCheck={false}
                        className="flex-1 min-w-40 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-2 text-sm uppercase tracking-widest" />
                    <button type="submit" disabled={pending || !typed.trim()} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
                        {pending ? t("joining") : t("join")}
                    </button>
                </form>
            )}
            {message && <p role="status" className={`text-sm ${message.ok ? "text-green-700 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>{message.text}</p>}
        </div>
    );
}

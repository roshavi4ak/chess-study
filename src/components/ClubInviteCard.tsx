"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Copy, RefreshCw } from "lucide-react";
import { regenerateJoinCode } from "@/app/actions/clubs";

export default function ClubInviteCard({ joinCode, link }: { joinCode: string; link: string }) {
    const t = useTranslations("Clubs");
    const router = useRouter();
    const [pending, startTransition] = useTransition();
    const [copied, setCopied] = useState(false);

    return (
        <section className="bg-white dark:bg-gray-800 shadow rounded-lg p-4 sm:p-6 space-y-3">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">{t("inviteLink")}</h2>
            <p className="text-sm text-gray-600 dark:text-gray-300">{t("inviteHint")}</p>
            <div className="flex flex-wrap items-center gap-2">
                <code className="flex-1 min-w-0 break-all rounded-lg bg-gray-100 dark:bg-gray-900 px-3 py-2 text-sm text-gray-800 dark:text-gray-200">{link}</code>
                <button type="button" onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700">
                    <Copy className="h-4 w-4" aria-hidden="true" />{copied ? t("copied") : t("copy")}
                </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <p className="text-gray-600 dark:text-gray-300">{t("code")}: <span className="font-mono font-bold tracking-widest text-gray-900 dark:text-white">{joinCode}</span></p>
                <button type="button" disabled={pending}
                    onClick={() => { if (confirm(t("newCodeConfirm"))) startTransition(async () => { await regenerateJoinCode(); router.refresh(); }); }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50">
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />{t("newCode")}
                </button>
            </div>
        </section>
    );
}

"use client";

import { useActionState, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { FamilyFormState } from "@/app/actions/family";

export default function FamilyForm({ action, children }: {
    action: (state: FamilyFormState, data: FormData) => Promise<FamilyFormState>;
    children: ReactNode;
}) {
    const t = useTranslations("Family");
    const [state, submit, pending] = useActionState(action, {});

    return (
        <form action={submit}>
            <fieldset disabled={pending} className="min-w-0 space-y-3">
                {children}
            </fieldset>
            {state.code && <InviteCode key={state.code} code={state.code} />}
            {state.message && (
                <p className="mt-2 text-sm" role={state.message === "invalidCode" || state.message === "unavailable" ? "alert" : "status"}>
                    {t(state.message)}
                </p>
            )}
        </form>
    );
}

function InviteCode({ code }: { code: string }) {
    const t = useTranslations("Family");
    const [copied, setCopied] = useState(false);

    return (
        <div className="mt-3 space-y-2 rounded-xl bg-indigo-50 p-3 dark:bg-indigo-950">
            <p className="text-sm">{t("shareCode")}</p>
            <div className="flex flex-wrap items-center gap-2">
                <output className="select-all break-all font-mono text-sm font-bold" dir="ltr">{code}</output>
                <button type="button" className="rounded px-2 py-1 text-sm font-semibold text-indigo-800 hover:underline dark:text-indigo-200"
                    onClick={async () => {
                        try {
                            await navigator.clipboard.writeText(code);
                            setCopied(true);
                        } catch {
                            setCopied(false);
                        }
                    }}>{copied ? t("copied") : t("copy")}</button>
            </div>
        </div>
    );
}

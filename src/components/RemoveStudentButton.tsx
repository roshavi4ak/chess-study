"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { UserMinus } from "lucide-react";
import { removeStudentFromClub } from "@/app/actions/clubs";

export default function RemoveStudentButton({ id, name }: { id: string; name: string }) {
    const t = useTranslations("Clubs");
    const router = useRouter();
    const [pending, startTransition] = useTransition();

    return (
        <button
            type="button"
            disabled={pending}
            onClick={() => {
                if (!confirm(t("removeConfirm", { name }))) return;
                startTransition(async () => {
                    await removeStudentFromClub(id);
                    router.refresh();
                });
            }}
            className="p-2 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 disabled:opacity-50"
            aria-label={t("remove")}
            title={t("remove")}
        >
            <UserMinus className="h-4 w-4" />
        </button>
    );
}

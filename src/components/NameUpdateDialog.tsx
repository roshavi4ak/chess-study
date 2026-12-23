"use client";

import { useState } from "react";
import type { Role } from "@prisma/client";
import { useTranslations } from "next-intl";
import { updateUserName } from "@/app/actions/users";
import { useRouter } from "next/navigation";

interface NameUpdateDialogProps {
    initialRole: Role;
    onSave: () => Promise<void>;
}

export default function NameUpdateDialog({ initialRole, onSave }: NameUpdateDialogProps) {
    const t = useTranslations("NameDialog");
    const [name, setName] = useState("");
    const [role, setRole] = useState<Role>(initialRole);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const router = useRouter();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim()) return;

        setIsSubmitting(true);
        setError(null);

        try {
            await updateUserName(name, role);
            await onSave();
            router.refresh();
        } catch (err) {
            console.error(err);
            setError(t("error"));
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 overflow-y-auto bg-black/70 flex items-center justify-center p-4 z-[100]">
            <div role="dialog" aria-modal="true" aria-labelledby="account-setup-title"
                className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl max-w-md w-full p-6 sm:p-8 border border-gray-100 dark:border-gray-800">
                <div className="text-center mb-6">
                    <h2 id="account-setup-title" className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
                        {t("title")}
                    </h2>
                    <p className="text-gray-600 dark:text-gray-400">
                        {t("description")}
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label htmlFor="account-setup-name" className="mb-1.5 block text-sm font-medium">{t("name")}</label>
                        <input
                            id="account-setup-name"
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder={t("placeholder")}
                            disabled={isSubmitting}
                            className="w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                            autoFocus
                            required
                            maxLength={100}
                        />
                    </div>
                    <div className="space-y-1.5">
                        <label htmlFor="account-setup-role" className="block text-sm font-medium">{t("role")}</label>
                        <select id="account-setup-role" value={role} onChange={event => setRole(event.target.value as Role)}
                            disabled={isSubmitting || initialRole !== "STUDENT"}
                            className="w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white">
                            <option value="STUDENT">{t("student")}</option>
                            <option value="COACH">{t("teacher")}</option>
                            <option value="PARENT">{t("parent")}</option>
                        </select>
                        {role === "COACH" && initialRole === "STUDENT" && <p className="text-sm text-gray-600 dark:text-gray-400">{t("teacherHint")}</p>}
                        {role === "PARENT" && <p className="text-sm text-gray-600 dark:text-gray-400">{t("parentHint")}</p>}
                    </div>

                    {error && (
                        <p role="alert" className="text-red-600 dark:text-red-400 text-sm text-center">
                            {error}
                        </p>
                    )}

                    <button
                        type="submit"
                        disabled={isSubmitting || !name.trim()}
                        className={`w-full py-3 rounded-xl font-semibold text-white transition-all ${isSubmitting || !name.trim()
                            ? "bg-gray-400 cursor-not-allowed"
                            : "bg-blue-600 hover:bg-blue-700 shadow-lg shadow-blue-500/30"
                            }`}
                    >
                        {isSubmitting ? "..." : t("save")}
                    </button>
                </form>
            </div>
        </div>
    );
}

import { useTranslations } from "next-intl";
import SignInButton from "./SignInButton";

export default function SharedLinkSignIn({ message }: { message: string }) {
    const t = useTranslations("Common");

    return (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-blue-200 bg-blue-50 p-4 text-gray-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-gray-100">
            <p className="max-w-prose">{message}</p>
            <SignInButton label={t("signInWithLichess")} />
        </div>
    );
}

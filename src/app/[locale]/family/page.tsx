import { UsersRound } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { signIn } from "@/auth";
import { updateFamily } from "@/app/actions/family";
import FamilyForm from "@/components/FamilyForm";
import { familyButton, familyField, familyMuted, familyPage, familyPanel, familySecondary } from "@/components/familyStyles";
import { Link } from "@/i18n/navigation";
import { activeFamilyInvite, getFamilyViewer, loadFamilyLinks } from "@/lib/familyLinks";

export default async function FamilyPage() {
    const [viewer, t] = await Promise.all([getFamilyViewer(), getTranslations("Family")]);

    if (!viewer) {
        return (
            <main className={familyPage}>
                <section className={familyPanel}>
                    <h1 className="text-3xl font-bold">{t("parentTitle")}</h1>
                    <p className={familyMuted}>{t("signInIntro")}</p>
                    <form action={async () => {
                        "use server";
                        const locale = await getLocale();
                        await signIn("lichess", { redirectTo: `/${locale}/dashboard` });
                    }}>
                        <button className={familyButton}>{t("signIn")}</button>
                    </form>
                </section>
            </main>
        );
    }

    const parent = viewer.role === "PARENT";
    const [links, invite] = await Promise.all([loadFamilyLinks(viewer), activeFamilyInvite(viewer.id)]);
    return (
        <main className={familyPage}>
            <header className="flex items-start gap-4 rounded-2xl bg-indigo-50 p-5 dark:bg-indigo-950">
                <UsersRound className="mt-1 size-7 shrink-0 text-indigo-700 dark:text-indigo-300" aria-hidden="true" />
                <div>
                    <h1 className="text-3xl font-bold">{t(parent ? "parentTitle" : "studentTitle")}</h1>
                    <p className={`mt-1 ${familyMuted}`}>{t(parent ? "parentIntro" : "studentIntro")}</p>
                </div>
            </header>

            <section aria-labelledby="family-connections" className={familyPanel}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 id="family-connections" className="text-xl font-semibold">{t(parent ? "children" : "parents")}</h2>
                    <form method="get">
                        <button className={familySecondary}>{t("refresh")}</button>
                    </form>
                </div>
                {links.length === 0 && <p className={familyMuted}>{t("noConnections")}</p>}
                <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                    {links.map(link => {
                        const account = parent ? link.student : link.parent;
                        const canApprove = !link.approvedAt && link.requestedBy !== viewer.id;
                        return (
                            <li key={link.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                                <div>
                                    <p className="font-semibold">{account.name || account.lichessId || t("unnamedAccount")}</p>
                                    {account.name && account.lichessId && <p className={familyMuted}>@{account.lichessId}</p>}
                                    <p className={familyMuted}>{t(link.approvedAt ? "active" : canApprove ? "confirmRequest" : "waitingForApproval")}</p>
                                </div>
                                <div className="flex flex-wrap items-start gap-2">
                                    {parent && link.approvedAt && <Link href={`/family/${link.id}`} prefetch={false} className={familyButton}>{t("viewProgress")}</Link>}
                                    <FamilyForm action={updateFamily}>
                                        <input type="hidden" name="linkId" value={link.id} />
                                        <div className="flex flex-wrap gap-2">
                                            {canApprove && <button name="intent" value="approve" className={familyButton}>{t("approve")}</button>}
                                            <button name="intent" value="remove" className={familySecondary}>{t(link.approvedAt ? "remove" : "cancelRequest")}</button>
                                        </div>
                                    </FamilyForm>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            </section>

            <div className="grid gap-4 sm:grid-cols-2">
                <section className={familyPanel}>
                    <h2 className="text-lg font-semibold">{t("createCode")}</h2>
                    <p className={familyMuted}>{t("codeIntro")}</p>
                    <FamilyForm action={updateFamily}>
                        <div className="flex flex-wrap gap-2">
                            <button name="intent" value="createCode" className={familyButton}>{t(invite ? "replaceCode" : "generateCode")}</button>
                            {invite && <button name="intent" value="cancelCode" className={familySecondary}>{t("cancelCode")}</button>}
                        </div>
                    </FamilyForm>
                </section>
                <section className={familyPanel}>
                    <h2 className="text-lg font-semibold">{t("enterCode")}</h2>
                    <p className={familyMuted}>{t("requestIntro")}</p>
                    <FamilyForm action={updateFamily}>
                        <input type="hidden" name="intent" value="redeem" />
                        <input aria-label={t("codeLabel")} name="code" required maxLength={80}
                            autoComplete="off" autoCapitalize="characters" spellCheck={false} dir="ltr" className={familyField} />
                        <button className={familyButton}>{t("sendRequest")}</button>
                    </FamilyForm>
                </section>
            </div>
        </main>
    );
}

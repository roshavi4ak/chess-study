import type { Prisma } from "@prisma/client";
import { getLocale, getTranslations } from "next-intl/server";
import { updateFamilyAsOwner } from "@/app/actions/family";
import FamilyForm from "@/components/FamilyForm";
import { familyButton, familyField, familyMuted, familyPage, familyPanel, familySecondary } from "@/components/familyStyles";
import { Link, redirect } from "@/i18n/navigation";
import { getViewer, isSiteAdmin } from "@/lib/clubAccess";
import { prisma } from "@/lib/db";
import { familyAccountFields, familyLinkRoles } from "@/lib/familyLinks";

function accountSearch(query: string): Prisma.UserWhereInput {
    if (!query) return {};
    return { OR: [
        { name: { contains: query, mode: "insensitive" } },
        { lichessId: { contains: query, mode: "insensitive" } },
    ] };
}

export default async function AdminFamilyPage({ searchParams }: {
    searchParams: Promise<{ parent?: string | string[]; student?: string | string[] }>;
}) {
    const [viewer, locale, t, filters] = await Promise.all([getViewer(), getLocale(), getTranslations("Family"), searchParams]);
    if (!isSiteAdmin(viewer?.lichessId)) return redirect({ href: "/dashboard", locale });

    const parent = typeof filters.parent === "string" ? filters.parent.trim().slice(0, 60) : "";
    const student = typeof filters.student === "string" ? filters.student.trim().slice(0, 60) : "";
    const parentWhere = { ...familyLinkRoles.parent, ...accountSearch(parent) };
    const studentWhere = { ...familyLinkRoles.student, ...accountSearch(student) };
    const picker = { select: familyAccountFields, orderBy: [{ name: "asc" }, { id: "asc" }], take: 50 } satisfies Prisma.UserFindManyArgs;

    const [parents, students, links] = await Promise.all([
        prisma.user.findMany({ ...picker, where: parentWhere }),
        prisma.user.findMany({ ...picker, where: studentWhere }),
        prisma.familyLink.findMany({
            where: { parent: parentWhere, student: studentWhere },
            select: { id: true, approvedAt: true, parent: { select: familyAccountFields }, student: { select: familyAccountFields } },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 51,
        }),
    ]);
    const label = (account: typeof parents[number]) =>
        account.name && account.lichessId ? `${account.name} (@${account.lichessId})` : account.name || account.lichessId || t("unnamedAccount");

    return (
        <main className={familyPage}>
            <header className="space-y-2">
                <Link href="/admin/clubs" className="text-sm font-semibold text-indigo-700 hover:underline dark:text-indigo-300">{t("backToClubs")}</Link>
                <h1 className="text-3xl font-bold">{t("adminTitle")}</h1>
                <p className={familyMuted}>{t("adminIntro")}</p>
            </header>
            <section className={familyPanel}>
                <form method="get" className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                    <label className="space-y-1 text-sm font-semibold">
                        <span>{t("findParent")}</span>
                        <input name="parent" defaultValue={parent} maxLength={60} className={familyField} />
                    </label>
                    <label className="space-y-1 text-sm font-semibold">
                        <span>{t("findStudent")}</span>
                        <input name="student" defaultValue={student} maxLength={60} className={familyField} />
                    </label>
                    <button className={familySecondary}>{t("search")}</button>
                </form>
                <FamilyForm action={updateFamilyAsOwner}>
                    <input type="hidden" name="intent" value="connect" />
                    <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                        <label className="min-w-0 space-y-1 text-sm font-semibold">
                            <span>{t("parentAccount")}</span>
                            <select name="parentId" required defaultValue="" className={familyField}>
                                <option value="" disabled>{t("chooseParent")}</option>
                                {parents.map(account => <option key={account.id} value={account.id}>{label(account)}</option>)}
                            </select>
                        </label>
                        <label className="min-w-0 space-y-1 text-sm font-semibold">
                            <span>{t("studentAccount")}</span>
                            <select name="studentId" required defaultValue="" className={familyField}>
                                <option value="" disabled>{t("chooseStudent")}</option>
                                {students.map(account => <option key={account.id} value={account.id}>{label(account)}</option>)}
                            </select>
                        </label>
                        <button disabled={!parents.length || !students.length} className={familyButton}>{t("connect")}</button>
                    </div>
                </FamilyForm>
            </section>
            <section className={familyPanel}>
                <h2 className="text-xl font-semibold">{t("connections")}</h2>
                {!links.length && <p className={familyMuted}>{t("noConnections")}</p>}
                {links.length > 50 && <p className={familyMuted}>{t("refineSearch")}</p>}
                <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                    {links.slice(0, 50).map(link => (
                        <li key={link.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                            <div>
                                <p className="font-semibold">{label(link.parent)} → {label(link.student)}</p>
                                <p className={familyMuted}>{t(link.approvedAt ? "active" : "waitingForApproval")}</p>
                            </div>
                            <FamilyForm action={updateFamilyAsOwner}>
                                <input type="hidden" name="intent" value="remove" />
                                <input type="hidden" name="linkId" value={link.id} />
                                <button className={familySecondary}>{t(link.approvedAt ? "remove" : "cancelRequest")}</button>
                            </FamilyForm>
                        </li>
                    ))}
                </ul>
            </section>
        </main>
    );
}

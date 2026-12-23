"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import { Pencil } from "lucide-react";
import type { Role } from "@prisma/client";
import { createClub, renameClub, setMembership, type AdminOverview, type AdminUser } from "@/app/actions/clubs";
import { PARENTS_CLUB_ID } from "@/lib/accountRoles";

const fieldClass = "rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-2 text-sm";
const buttonClass = "px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50";

function useAction() {
    const t = useTranslations("Clubs");
    const router = useRouter();
    const { update } = useSession();
    const [pending, startTransition] = useTransition();
    const [error, setError] = useState<string | null>(null);
    const run = (action: () => Promise<void>, after?: () => void) => {
        setError(null);
        startTransition(async () => {
            try {
                await action();
                after?.();
                await update();
                router.refresh();
            } catch {
                setError(t("error"));
            }
        });
    };
    return { pending, error, run };
}

export default function ClubAdmin({ overview }: { overview: AdminOverview }) {
    const t = useTranslations("Clubs");
    const tRole = useTranslations("Role");
    const locale = useLocale();
    const { pending, error, run } = useAction();
    const [name, setName] = useState("");
    const [clubQuery, setClubQuery] = useState("");
    const [clubSort, setClubSort] = useState("name-asc");
    const search = clubQuery.trim().toLocaleLowerCase(locale);
    const visibleClubs = overview.clubs.filter(club =>
        club.name.toLocaleLowerCase(locale).includes(search) || club.joinCode.toLowerCase().includes(search),
    );
    visibleClubs.sort((a, b) => {
        const byName = a.name.localeCompare(b.name, locale);
        if (clubSort === "students-desc") return b.studentCount - a.studentCount || byName;
        return clubSort === "name-desc" ? -byName : byName;
    });

    return (
        <div className="space-y-6">
            <section className="bg-white dark:bg-gray-800 shadow rounded-lg p-4 sm:p-6 space-y-4">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">{t("clubsTitle")}</h2>
                <div className="flex flex-wrap gap-2">
                    <input type="search" aria-label={t("searchClubs")} placeholder={t("searchClubs")} value={clubQuery} onChange={event => setClubQuery(event.target.value)} className={`${fieldClass} flex-1 min-w-48`} />
                    <select aria-label={t("sortClubs")} value={clubSort} onChange={event => setClubSort(event.target.value)} className={fieldClass}>
                        <option value="name-asc">{t("nameAscending")}</option>
                        <option value="name-desc">{t("nameDescending")}</option>
                        <option value="students-desc">{t("mostStudents")}</option>
                    </select>
                </div>
                {visibleClubs.length === 0 ? <p className="text-sm text-gray-500 dark:text-gray-400">{t("noMatchingClubs")}</p> : (
                    <ul className="divide-y divide-gray-100 dark:divide-gray-700">
                        {visibleClubs.map(club => <ClubRow key={club.id} club={club} />)}
                    </ul>
                )}
                <form className="flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); if (name.trim()) run(() => createClub(name), () => setName("")); }}>
                    <label className="sr-only" htmlFor="new-club">{t("newClubName")}</label>
                    <input id="new-club" value={name} onChange={event => setName(event.target.value)} placeholder={t("newClubName")} maxLength={80} className={`${fieldClass} flex-1 min-w-48`} />
                    <button type="submit" disabled={pending || !name.trim()} className={buttonClass}>{t("createClub")}</button>
                </form>
                {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
            </section>

            <section className="bg-white dark:bg-gray-800 shadow rounded-lg p-4 sm:p-6 space-y-4">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">{t("accountsTitle")}</h2>
                <p className="text-sm text-gray-600 dark:text-gray-300">{t("accountsHint")}</p>
                {/* The account filters live in the URL and run before the server limits results. */}
                <form className="flex flex-wrap gap-2" method="get">
                    <label className="sr-only" htmlFor="user-search">{t("search")}</label>
                    <input id="user-search" type="search" name="q" defaultValue={overview.query} placeholder={t("search")} className={`${fieldClass} w-full`} />
                    <select name="role" aria-label={t("filterByRole")} defaultValue={overview.role} className={fieldClass}>
                        <option value="">{t("allRoles")}</option>
                        <option value="COACH">{tRole("coach")}</option>
                        <option value="STUDENT">{tRole("student")}</option>
                        <option value="PARENT">{tRole("parent")}</option>
                        <option value="TEACHER_REQUEST">{tRole("teacherPending")}</option>
                    </select>
                    <select name="club" aria-label={t("filterByClub")} defaultValue={overview.club} className={`${fieldClass} max-w-full`}>
                        <option value="">{t("allClubs")}</option>
                        <option value="none">{t("noClub")}</option>
                        <option value={PARENTS_CLUB_ID}>{t("parentsClub")}</option>
                        {overview.clubs.map(club => <option key={club.id} value={club.id}>{club.name}</option>)}
                    </select>
                    <select name="sort" aria-label={t("sortAccounts")} defaultValue={overview.sort} className={fieldClass}>
                        <option value="coaches-first">{t("coachesFirst")}</option>
                        <option value="name-asc">{t("nameAscending")}</option>
                        <option value="name-desc">{t("nameDescending")}</option>
                    </select>
                    <button type="submit" className={buttonClass}>{t("applyAccountFilters")}</button>
                </form>
                {!overview.query && !overview.role && !overview.club && <p className="text-xs text-gray-500 dark:text-gray-400">{t("showDefault")}</p>}
                {overview.users.length === 0 ? <p className="text-sm text-gray-500 dark:text-gray-400">{t("noAccounts")}</p> : (
                    <ul className="divide-y divide-gray-100 dark:divide-gray-700">
                        {overview.users.map(user => <UserRow key={user.id} user={user} clubs={overview.clubs} />)}
                    </ul>
                )}
            </section>
        </div>
    );
}

function ClubRow({ club }: { club: AdminOverview["clubs"][number] }) {
    const t = useTranslations("Clubs");
    const { pending, error, run } = useAction();
    const [editing, setEditing] = useState(false);
    const [name, setName] = useState(club.name);

    return (
        <li className="py-3 space-y-1">
            {editing ? (
                <form className="flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); if (name.trim()) run(() => renameClub(club.id, name), () => setEditing(false)); }}>
                    <input value={name} onChange={event => setName(event.target.value)} maxLength={80} aria-label={t("rename")} className={`${fieldClass} flex-1 min-w-48`} autoFocus />
                    <button type="submit" disabled={pending || !name.trim()} className={buttonClass}>{t("save")}</button>
                    <button type="button" onClick={() => { setEditing(false); setName(club.name); }} className="px-3 py-2 text-sm text-gray-600 dark:text-gray-300">{t("cancel")}</button>
                </form>
            ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium text-gray-900 dark:text-white">
                        {club.name}
                        <span className="ml-2 text-sm font-normal text-gray-500 dark:text-gray-400">{t("studentsTitle", { count: club.studentCount })} · {t("code")} <span className="font-mono">{club.joinCode}</span></span>
                    </p>
                    <button type="button" onClick={() => setEditing(true)} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700">
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />{t("rename")}
                    </button>
                </div>
            )}
            <p className="text-sm text-gray-600 dark:text-gray-300">
                {t("coachesTitle")}: {club.coaches.length ? club.coaches.map(coach => coach.name ?? coach.lichessId).join(", ") : <span className="text-amber-700 dark:text-amber-400">{t("noCoaches")}</span>}
            </p>
            {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        </li>
    );
}

function UserRow({ user, clubs }: { user: AdminUser; clubs: AdminOverview["clubs"] }) {
    const t = useTranslations("Clubs");
    const tRole = useTranslations("Role");
    const { pending, error, run } = useAction();
    const [role, setRole] = useState<Role>(user.role);
    const [clubIds, setClubIds] = useState(() => user.clubIds.filter(id => id !== PARENTS_CLUB_ID));
    const [saved, setSaved] = useState(false);
    const parent = role === "PARENT";
    const changed = role !== user.role || (!parent && [...clubIds].sort().join(",") !== [...user.clubIds].sort().join(","));
    const invalid = role === "COACH" && !clubIds.length;

    return (
        <li className="py-3">
            <form className="flex flex-wrap items-center gap-2" onSubmit={event => {
                event.preventDefault();
                if (!invalid) run(() => setMembership(user.id, { role, clubIds: parent ? [] : clubIds }), () => {
                    if (parent) setClubIds([]);
                    setSaved(true);
                });
            }}>
                <div className="flex-1 min-w-48">
                    <p className="font-medium text-gray-900 dark:text-white">{user.name ?? "?"}</p>
                    {user.lichessId && <p className="text-xs text-gray-500 dark:text-gray-400">lichess.org/@/{user.lichessId}</p>}
                    {user.teacherRequested && !(saved && role === "COACH") && <p className="text-xs font-medium text-amber-700 dark:text-amber-400">{tRole("teacherPending")}</p>}
                </div>
                <select value={role} disabled={pending} onChange={event => { setRole(event.target.value as Role); setSaved(false); }} aria-label={t("role")} className={fieldClass}>
                    <option value="STUDENT">{tRole("student")}</option>
                    <option value="COACH">{tRole("coach")}</option>
                    <option value="PARENT">{tRole("parent")}</option>
                </select>
                {parent ? (
                    <span className="rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-gray-600">{t("parentsClub")}</span>
                ) : <fieldset disabled={pending} className="flex flex-wrap gap-x-4 gap-y-2 rounded-lg border border-gray-300 dark:border-gray-600 px-3 pb-2 min-w-0 max-w-full">
                    <legend className="px-1 text-xs text-gray-500 dark:text-gray-400">{t("clubMemberships")}</legend>
                    {clubs.map(club => <label key={club.id} className="inline-flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200">
                        <input type="checkbox" checked={clubIds.includes(club.id)} onChange={event => {
                            setClubIds(ids => event.target.checked ? [...ids, club.id] : ids.filter(id => id !== club.id)); setSaved(false);
                        }} />{club.name}
                    </label>)}
                    {!clubs.length && <span className="text-sm text-gray-500">{t("noClub")}</span>}
                </fieldset>}
                <button type="submit" disabled={pending || !changed || invalid} className={buttonClass}>{t("save")}</button>
                {saved && !changed && <span role="status" className="text-sm text-green-700 dark:text-green-400">{t("saved")}</span>}
            </form>
            {parent && user.role !== "PARENT" && <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{t("parentClubEnrollment")}</p>}
            {!parent && user.role === "PARENT" && <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{t("leaveParentClub")}</p>}
            {invalid && <p className="mt-1 text-sm text-amber-700 dark:text-amber-400">{t("coachNeedsClub")}</p>}
            {error && <p role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">{error}</p>}
        </li>
    );
}

"use client";

import { useTranslations } from "next-intl";
import type { ClubChoice } from "@/lib/clubScope";
import { PARENTS_CLUB_ID } from "@/lib/accountRoles";

export default function ClubScopePicker({ clubs, value, onChange }: { clubs: ClubChoice[]; value: string[]; onChange(ids: string[]): void }) {
    const t = useTranslations("Teams");
    if (!clubs.length) return null;
    return <fieldset className="space-y-2 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
        <legend className="px-1 text-sm font-bold">{t("participatingClubs")}</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
            {clubs.map(club => <label key={club.id} className="inline-flex min-w-0 items-center gap-2 text-sm">
                <input type="checkbox" checked={value.includes(club.id)} onChange={event => {
                    if (!event.target.checked) onChange(value.filter(id => id !== club.id));
                    else if (club.id === PARENTS_CLUB_ID) onChange([club.id]);
                    else onChange([...value.filter(id => id !== PARENTS_CLUB_ID), club.id]);
                }} />
                <span className="break-words">{club.name}</span>
            </label>)}
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400">{t("sharedClubsHelp")}</p>
        {!value.length && <p role="alert" className="text-sm text-amber-700 dark:text-amber-300">{t("selectAClub")}</p>}
    </fieldset>;
}

export function ClubScopeLabels({ clubs = [] }: { clubs?: ClubChoice[] }) {
    return clubs.length ? <p className="text-xs font-medium text-indigo-600 dark:text-indigo-300">{clubs.map(club => club.name).join(" · ")}</p> : null;
}

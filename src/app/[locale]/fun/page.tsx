"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Balsamiq_Sans } from "next/font/google";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { getBotWins, getPersonalBests, type PersonalBests } from "@/app/actions/play";
import StoryBook from "@/components/StoryBook";
import { BOTS } from "@/lib/bots";
import { SHELVES, type BookKey } from "@/lib/storyShelves";
import { TOWER_LEVELS, towerKey } from "@/lib/tower";

// A storybook face with clear printed letters, so the youngest children can read the titles.
const storyFont = Balsamiq_Sans({ weight: "700", subsets: ["cyrillic", "latin"] });

export default function FunPage() {
    const t = useTranslations("FunHub");
    const [bests, setBests] = useState<PersonalBests | null>(null);
    const [beaten, setBeaten] = useState<number | null>(null);

    useEffect(() => {
        getPersonalBests().then(setBests).catch(() => undefined);
        getBotWins().then(wins => setBeaten(Object.values(wins).filter(count => count > 0).length)).catch(() => undefined);
    }, []);

    const towersPassed = TOWER_LEVELS.filter((_, level) => bests?.byKey?.[towerKey(level)] !== undefined).length;
    const ribbon = (key: BookKey) => {
        if (key === "tower" && towersPassed) return t("towerPassed", { count: towersPassed, total: TOWER_LEVELS.length });
        if (key === "streak" && bests?.streak) return t("best", { score: bests.streak });
        if (key === "coordinates" && bests?.coordinates) return t("best", { score: bests.coordinates });
        if (key === "bots" && beaten !== null) return t("botsBeaten", { count: beaten, total: BOTS.length });
        return null;
    };

    return (
        <main className="min-h-[calc(100dvh-4rem)] bg-[#4a2817] dark:bg-[#2a160c]">
            <div className="mx-auto max-w-6xl space-y-10 px-4 pb-14 pt-6 sm:px-6">
                <StoryBook titleFont={storyFont.className} />
                <p className="text-[#ffe8bf]">{t("intro")}</p>
                {SHELVES.map(shelf => (
                    <section key={shelf.id} aria-labelledby={`shelf-${shelf.id}`}>
                        <h2 id={`shelf-${shelf.id}`} className={`${storyFont.className} mb-4 text-2xl text-[#ffe8bf] sm:text-3xl`}>{t(`shelf_${shelf.id}`)}</h2>
                        {/* Each book carries its own piece of the plank, so every row of a wrapped shelf stands on wood. */}
                        <ul className={`grid grid-cols-2 gap-x-5 gap-y-7 overflow-x-clip rounded-sm px-2.5 sm:grid-cols-3 sm:gap-x-7 sm:px-3.5 ${shelf.books.length > 4 ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
                            {shelf.books.map(book => (
                                <li key={book.key} className="relative flex pb-6 after:absolute after:inset-x-[-1rem] after:bottom-0 after:h-6 after:border-t-4 after:border-t-[#cf8d4c] after:bg-[#a8672f] after:border-b-[6px] after:border-b-[#6f411b] last:after:right-[-100vw]">
                                    <Link href={book.href} style={{ backgroundColor: shelf.color }}
                                        className="fx-book relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden rounded-l rounded-r-xl border-l-[9px] border-black/30 text-white shadow-[5px_0_0_#f6efe0,6px_3px_10px_rgba(0,0,0,0.45)] focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-[#ffd34d]">
                                        <Image src={book.art} alt="" width={640} height={640} className="h-36 w-full object-cover object-[50%_25%] sm:h-48" />
                                        {ribbon(book.key) && <span className="absolute right-2 top-0 max-w-[90%] rounded-b-lg bg-[#ffd34d] px-2 py-1 text-xs font-bold text-[#3a1f10] shadow">{ribbon(book.key)}</span>}
                                        <span className="flex flex-1 flex-col gap-1 p-3 pb-4">
                                            <span className={`${storyFont.className} break-words text-lg leading-tight`}>{t(`${book.key}Title`)}</span>
                                            <span className="text-sm font-medium leading-snug">{t(`${book.key}Text`)}</span>
                                        </span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </section>
                ))}
            </div>
        </main>
    );
}

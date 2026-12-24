"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { getNextAdventures } from "@/app/actions/continue";
import { getDailyMission, type MissionView } from "@/app/actions/mission";
import { buildContinuePath, type Adventures } from "@/lib/continuePath";
import { playSound } from "@/lib/sounds";
import { FIRST_PAGES, stopArtwork } from "@/lib/storyShelves";
import { useStopText } from "./useStopText";

interface Page { title: string; href: string; art: string }

// The open book: the child's next task on the picture page, with up to two other tasks to turn to.
export default function StoryBook({ titleFont }: { titleFont: string }) {
    const [path, setPath] = useState<{ mission: MissionView | null; adventures: Adventures | null } | null>(null);
    useEffect(() => {
        Promise.all([getDailyMission().catch(() => null), getNextAdventures().catch(() => null)])
            .then(([mission, adventures]) => setPath({ mission, adventures }));
    }, []);
    if (!path) return <div className="h-96 animate-pulse rounded-2xl border-[10px] border-[#8f2f1b] bg-[#fff8e8]" />;
    return <OpenBook {...path} titleFont={titleFont} />;
}

function OpenBook({ mission, adventures, titleFont }: { mission: MissionView | null; adventures: Adventures | null; titleFont: string }) {
    const t = useTranslations("FunHub");
    const tContinue = useTranslations("Continue");
    const text = useStopText(mission);
    const { stops, current, others } = useMemo(() => buildContinuePath(mission, adventures), [mission, adventures]);
    const [open, setOpen] = useState(0);

    const next = current >= 0 ? stops[current] : null;
    const pages: Page[] = next
        ? [next, ...others].map(stop => ({ ...text(stop), art: stopArtwork(stop) }))
        : FIRST_PAGES.map(book => ({ title: t(`${book.key}Title`), href: book.href, art: book.art }));
    const page = pages[open];
    const intro = !next ? t("storyStart") : next.kind === "level" ? tContinue("dayDone") : t("story");
    return (
        <section aria-label={t("yourBook")} className="overflow-hidden rounded-2xl border-[10px] border-[#8f2f1b] bg-[#fff8e8] text-[#3a1f10] shadow-2xl md:flex md:min-h-[25rem]">
            <div className="relative h-52 shrink-0 bg-[#e9d3a4] sm:h-72 md:h-auto md:w-[46%]">
                <Image key={page.art} src={page.art} alt="" fill sizes="(min-width: 768px) 32rem, 100vw" className="fx-leaf object-cover object-[50%_30%]" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col justify-center gap-4 p-5 sm:p-8 md:shadow-[inset_18px_0_22px_-16px_rgba(74,40,23,0.55)]">
                <h1 className={`${titleFont} text-4xl sm:text-[2.6rem]`}>{t("title")}</h1>
                <p aria-live="polite" className="text-lg font-semibold leading-snug">{intro} <span className="block break-words text-xl font-bold text-[#8f2f1b]">{page.title}</span></p>
                <Link href={page.href} className={`${titleFont} flex min-h-14 items-center justify-center self-stretch rounded-2xl bg-[#c2410c] px-10 py-2 text-2xl text-white shadow-[0_5px_0_#7a2608] hover:bg-[#a8370a] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#c2410c] sm:self-start`}>{tContinue("button")}</Link>
                {pages.length > 1 && (
                    <div className="space-y-2">
                        <p className="font-semibold">{t("choosePage")}</p>
                        <div className="flex flex-wrap gap-2">
                            {pages.map((entry, index) => (
                                <button key={entry.href} type="button" aria-pressed={index === open} onClick={() => { setOpen(index); playSound("card"); }}
                                    className={`min-h-11 max-w-full break-words rounded-xl border-2 border-[#8f2f1b] px-4 py-1.5 text-left font-semibold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#c2410c] ${index === open ? "bg-[#ffd98a]" : "bg-white hover:bg-[#fff0cc]"}`}>{entry.title}</button>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}

"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Volume2, VolumeX } from "lucide-react";
import { setEffects, useEffects, useMotionAllowed } from "@/lib/effects";
import { playSound } from "@/lib/sounds";

// Tells the stylesheet about the child's own choice; without one it follows the device setting.
export function EffectsRoot() {
    const { motion } = useEffects();
    useEffect(() => {
        if (motion === null) delete document.documentElement.dataset.motion;
        else document.documentElement.dataset.motion = motion ? "on" : "off";
    }, [motion]);
    return null;
}

export default function EffectsMenu({ className }: { className?: string }) {
    const t = useTranslations("Effects");
    const { sound, readAloud } = useEffects();
    const motion = useMotionAllowed();
    const [open, setOpen] = useState(false);
    const box = useRef<HTMLDivElement>(null);
    const toggle = useRef<HTMLButtonElement>(null);
    const id = useId();

    useEffect(() => {
        if (!open) return;
        const outside = (event: PointerEvent) => { if (event.target instanceof Node && !box.current?.contains(event.target)) setOpen(false); };
        document.addEventListener("pointerdown", outside);
        return () => document.removeEventListener("pointerdown", outside);
    }, [open]);

    const options = [
        { key: "sound", checked: sound, change: (value: boolean) => { setEffects({ sound: value }); if (value) playSound("star"); } },
        { key: "motion", checked: motion, change: (value: boolean) => setEffects({ motion: value }) },
        { key: "readAloud", checked: readAloud, change: (value: boolean) => setEffects({ readAloud: value }) },
    ];
    return (
        <div ref={box} className="lg:relative" onKeyDown={event => {
            if (event.key !== "Escape" || !open) return;
            event.preventDefault(); event.stopPropagation();
            setOpen(false); toggle.current?.focus();
        }}>
            <button ref={toggle} type="button" aria-label={t("title")} title={t("title")} aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)} className={className}>
                {sound ? <Volume2 className="size-5" aria-hidden="true" /> : <VolumeX className="size-5" aria-hidden="true" />}
            </button>
            <div id={id} hidden={!open} className="absolute inset-x-3 top-full z-30 rounded-xl border border-gray-200 bg-white p-3 text-gray-900 shadow-lg lg:left-auto lg:right-0 lg:mt-1 lg:w-72 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100">
                {options.map(({ key, checked, change }) => (
                    <label key={key} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
                        <input type="checkbox" checked={checked} onChange={event => change(event.target.checked)} className="size-5" />{t(key)}
                    </label>
                ))}
            </div>
        </div>
    );
}

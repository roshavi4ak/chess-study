"use client";

import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Square, Volume2 } from "lucide-react";
import { useEffects } from "@/lib/effects";

function subscribe(onChange: () => void) {
    window.speechSynthesis?.addEventListener("voiceschanged", onChange);
    return () => window.speechSynthesis?.removeEventListener("voiceschanged", onChange);
}
export default function ReadAloud({ text }: { text: string }) {
    const t = useTranslations("MicroLessons");
    const locale = useLocale();
    const [speaking, setSpeaking] = useState(false);
    const available = useSyncExternalStore(subscribe, () => typeof window !== "undefined" && !!window.speechSynthesis?.getVoices().some(voice => voice.lang.toLowerCase().startsWith(locale)), () => false);
    const { readAloud } = useEffects();
    useEffect(() => () => { window.speechSynthesis?.cancel(); }, [text]);
    function read() {
        window.speechSynthesis.cancel();
        const voice = window.speechSynthesis.getVoices().find(item => item.lang.toLowerCase().startsWith(locale));
        if (!voice) return;
        const speech = new SpeechSynthesisUtterance(text);
        speech.voice = voice;
        speech.lang = voice.lang;
        speech.rate = 0.85;
        speech.onstart = () => setSpeaking(true);
        speech.onend = () => setSpeaking(false);
        speech.onerror = () => setSpeaking(false);
        window.speechSynthesis.speak(speech);
    }
    // Young children can turn this on once in the sound menu; then every lesson step is read to them.
    const readNow = useEffectEvent(() => { read(); });
    useEffect(() => {
        if (readAloud && available) readNow();
    }, [readAloud, available, text]);
    function toggle() {
        window.speechSynthesis.cancel();
        if (speaking) setSpeaking(false);
        else read();
    }
    if (!available) return <p className="text-xs text-gray-500 dark:text-gray-400">{t("voiceUnavailable")}</p>;
    const Icon = speaking ? Square : Volume2;
    return <button type="button" onClick={toggle} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-indigo-600 px-4 font-bold text-white hover:bg-indigo-700"><Icon className="h-5 w-5" aria-hidden />{t(speaking ? "stopAudio" : "listen")}</button>;
}

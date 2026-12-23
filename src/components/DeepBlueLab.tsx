"use client";

import { useEffect, useState } from "react";
import { Chess } from "chess.js";
import { translate, type Language } from "@/data/chess-history/deep-blue";

const paths = [
    ["e4", "e5", "c5"],
    ["d4", "d5", "Nf6"],
    ["Nf3", "d5", "c5"],
];
const symbols = {k:"♚", q:"♛", r:"♜", b:"♝", n:"♞", p:"♟"};
const keyStyle = "rounded-lg border border-cyan-600 px-2 py-2 hover:bg-cyan-900 aria-pressed:bg-cyan-300 aria-pressed:text-slate-950";

export default function DeepBlueLab({ locale }: { locale: Language }) {
    const t = translate(locale);
    const [branch, choose] = useState(0);
    const [reply, answer] = useState(0);
    const [time, tick] = useState(0);
    const [running, run] = useState(false);
    useEffect(() => {
        if (!running) return;
        const start = performance.now();
        const timer = setInterval(() => {
            const elapsed = Math.min(5000, Math.round(performance.now()-start));
            tick(elapsed);
            if (elapsed === 5000) run(false);
        }, 50);
        return () => clearInterval(timer);
    }, [running]);
    const chess = new Chess();
    chess.move(paths[branch][0]);
    if (reply) chess.move(paths[branch][reply]);
    const count = chess.moves().length;
    const line = paths[branch][0] + (reply ? " " + paths[branch][reply] : "");
    return <section id="search" className="scroll-mt-4 overflow-hidden rounded-3xl bg-gradient-to-br from-blue-950 to-slate-950 p-5 text-white sm:p-8">
        <h2 className="font-serif text-3xl font-semibold">{t("Inside the search tree", "В дървото на вариантите")}</h2>
        <p className="mt-3 max-w-2xl">{t("White can start in 20 ways. Black has 20 replies to each. That’s 400 paths already! Try three of the openings below, then pick a reply.", "Белите имат 20 първи хода. На всеки от тях черните могат да отговорят по 20 начина. Вече има 400 варианта! Пробвай трите начала и избери отговор.")}</p>
        <div className="my-5 grid items-center gap-6 md:grid-cols-[1fr_0.7fr]">
            <div className="text-center">
                <span className="rounded-full bg-blue-800 px-4 py-2 font-semibold">{t("Start","Начало")}</span>
                <svg className="mt-2 h-10 w-full" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden>
                    {[0,1,2].map(n => <path key={n} d={`M150 0 C150 20 ${50+n*100} 20 ${50+n*100} 40`} stroke={n===branch?"#67e8f9":"#475569"} fill="none" strokeWidth="3" />)}
                </svg>
                <div className="grid grid-cols-3 gap-2">{paths.map(([move],i) =>
                    <button className={keyStyle} key={move} aria-pressed={i===branch} onClick={() => {choose(i); answer(0);}}>1.{move}</button>)}</div>
                <svg className="h-10 w-full" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden>
                    {[1,2].map(n => <path key={n} d={`M${50+branch*100} 0 L${75+(n-1)*150} 40`} stroke={n===reply?"#67e8f9":"#64748b"} strokeWidth="3" />)}
                </svg>
                <div className="grid grid-cols-2 gap-2">{paths[branch].slice(1).map((move,i) =>
                    <button className={keyStyle} key={move} aria-pressed={i+1===reply} onClick={() => answer(i+1)}>1…{move}</button>)}</div>
                <p className="mt-4 text-cyan-200" aria-live="polite">1.{line} · {reply ? t("White","Бели") : t("Black","Черни")} · {count} {t("legal moves","възможни хода")}</p>
            </div>
            <div aria-label={"1."+line} role="img" className="mx-auto grid aspect-square w-full max-w-72 grid-cols-8 grid-rows-8 overflow-hidden rounded-xl">
                {chess.board().flat().map((p,i) => <span key={i} className={`grid place-items-center text-2xl leading-none sm:text-3xl ${(Math.floor(i/8)+i)%2?"bg-sky-600":"bg-sky-200"} ${p?.color==="w"?"text-white [text-shadow:0_1px_3px_black]":"text-slate-950"}`}>{p && symbols[p.type]}</span>)}
            </div>
        </div>
        <div className="rounded-2xl bg-black/30 p-4">
            <p>{t("Start the clock. How many different moves can you name in five seconds? Here’s what counting 200 million positions per second would look like.", "Пусни часовника. Колко различни хода можеш да назовеш за пет секунди? Ето как изглежда броенето на 200 милиона позиции в секунда.")}</p>
            <div className="my-3 flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono text-2xl font-bold text-cyan-300 sm:text-4xl">{(time*200000).toLocaleString(locale === "bg" ? "bg-BG":"en-US")}</span>
                <button className={keyStyle} onClick={() => { if (!running) tick(0); run(!running); }}>
                    {running ? t("Stop", "Спри") : t("▶ Race 5 s", "▶ Старт 5 сек.")}</button>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-700"><div className="h-full bg-cyan-300" style={{width: time/50+"%"}} /></div>
            <p className="mt-3 text-sm text-slate-300">{t("This is a simulation. A position is one arrangement of pieces with a side to move. Counting positions and choosing a good move are different jobs.", "Това е симулация. Позицията показва разположението на фигурите и кой е на ход. Да броиш позиции и да избираш добър ход са различни задачи.")}</p>
        </div>
    </section>;
}

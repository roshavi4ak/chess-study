"use client";

import { useEffect, useMemo, useState } from "react";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";
import { useLegalMoves } from "@/hooks/useLegalMoves";
import games from "@/data/chess-history/deep-blue-games.json";
import { guides, translate, type Language } from "@/data/chess-history/deep-blue";

const button = "rounded-lg px-3 py-2 min-h-11 bg-slate-700 text-white hover:bg-slate-600 disabled:opacity-40";
type Game = typeof games[number];

export default function DeepBlueReplay({ locale }: { locale: Language }) {
    const t = translate(locale);
    const [selected, select] = useState(games[0]);
    const lessons = guides(locale);
    return <section id="game-replays" className="scroll-mt-4 space-y-4 rounded-3xl bg-slate-950 p-3 text-white sm:p-6">
        <h2 className="font-serif text-3xl font-semibold">{t("The match room", "В залата за игра")}</h2>
        <p className="text-sm text-slate-300">{t("Pick a game. ★ pauses for your move. Scores are shown as Kasparov – Deep Blue.", "Избери партия. При ★ играта спира за твоя ход. Резултатите са в ред Каспаров – Deep Blue.")}</p>
        <div className="grid gap-4 lg:grid-cols-2">
            {[1996, 1997].map(year => <div key={year}>
                <h3 className="mb-2 flex justify-between font-semibold">{year} · {year === 1996 ? t("Philadelphia", "Филаделфия") : t("New York", "Ню Йорк")}
                    <span className="text-cyan-300">{year === 1996 ? "4 – 2" : "2½ – 3½"}</span></h3>
                <div className="grid grid-cols-6 gap-1">{games.filter(g => g.year === year).map(g => {
                    const star = lessons[year + "-" + g.round];
                    const score = g.blueWhite ? g.result.split("–").reverse().join("–") : g.result;
                    return <button key={g.round} aria-pressed={g === selected} onClick={() => select(g)}
                        className="rounded-lg bg-slate-800 py-2 text-sm hover:bg-slate-700 aria-pressed:bg-cyan-300 aria-pressed:text-slate-950">
                        {g.round}{star && "★"}<strong className="block">{score}</strong>
                    </button>;
                })}</div>
            </div>)}
        </div>
        <Player key={selected.year + "-" + selected.round} game={selected} locale={locale} />
    </section>;
}

function Player({ game, locale }: { game: Game; locale: Language }) {
    const t = translate(locale);
    const guide = useMemo(() => guides(locale)[game.year + "-" + game.round], [locale, game]);
    const moves = useMemo(() => {
        const chess = new Chess();
        chess.loadPgn(game.pgn);
        return chess.history({ verbose: true });
    }, [game]);
    const [ply, setPly] = useState(0);
    const [playing, play] = useState(false);
    const [feedback, respond] = useState("");
    const [flipped, flip] = useState(false);
    const current = moves[ply - 1];
    const position = useMemo(() => new Chess(current?.after), [current]);
    const puzzle = guide && ply === guide.pause;
    const finished = ply === moves.length;
    const next = moves[ply];
    const name = t("Kasparov", "Каспаров");
    const players = game.blueWhite ? ["Deep Blue", name] : [name, "Deep Blue"];
    function jump(to: number) {
        play(false);
        respond("");
        setPly(to);
    }
    function guess(correct: boolean) {
        if (correct) jump(ply + 1);
        respond(correct ? t("Exactly! You found the move.", "Точно така! Откри хода.") :
            t("A legal move. Try another to match the game.", "Ходът е възможен. Опитай пак да откриеш хода от партията."));
        return false;
    }
    const controls = useLegalMoves({
        game: position,
        onMove: move => guess(next.from === move.from && next.to === move.to),
    });
    useEffect(() => {
        if (!playing) return;
        const timer = window.setTimeout(() => {
            const to = ply + 1;
            setPly(to);
            if (to === moves.length || to === guide?.pause || guide?.notes[to]) play(false);
        }, 950);
        return () => window.clearTimeout(timer);
    }, [playing, ply, moves, guide]);

    return <div className="grid items-start gap-4 md:grid-cols-[1.15fr_1fr]">
        <div className="min-w-0">
            <h3 className="mb-2 text-sm">{game.year} · {t("Game", "Партия")} {game.round} · ♔ {players[0]} – ♚ {players[1]}</h3>
            <div className="aspect-square overflow-hidden rounded-lg">
                <Chessboard options={{
                    id: "history-blue", position: position.fen(), boardOrientation: flipped ? "black" : "white",
                    allowDragging: !!puzzle, animationDurationInMs: 260,
                    arrows: guide?.arrows[ply]?.map(([startSquare, endSquare], i) => ({
                        startSquare, endSquare, color: i ? "#0e7490" : "#c2410c",
                    })) ?? [],
                    squareStyles: {
                        ...(current && { [current.from]: {backgroundColor:"#f8dd78"}, [current.to]: {backgroundColor:"#efbf4f"} }),
                        ...(puzzle && controls.optionSquares),
                    },
                    onSquareClick: puzzle ? controls.onSquareClick : undefined,
                    onPieceClick: puzzle ? controls.onPieceClick : undefined,
                    onPieceDrop: puzzle ? args => { void controls.onPieceDrop(args); return false; } : undefined,
                }} />
            </div>
            <div className="mt-2 flex flex-wrap justify-between gap-1">
                <button className={button} aria-label={t("Start", "Начало")} onClick={() => jump(0)}>↤</button>
                <button className={button} disabled={!ply} aria-label={t("Previous", "Назад")} onClick={() => jump(ply-1)}>←</button>
                <button className={button} disabled={!!puzzle || finished} onClick={() => { respond(""); play(!playing); }}>
                    {playing ? t("Pause", "Пауза") : t("▶ Play", "▶ Пусни")}</button>
                <button className={button} disabled={finished} aria-label={t("Next", "Напред")} onClick={() => jump(ply+1)}>→</button>
                <button className={button} aria-label={t("End", "Край")} onClick={() => jump(moves.length)}>↦</button>
                <button className={button} aria-label={t("Flip", "Обърни")} onClick={() => flip(!flipped)}>⇅</button>
            </div>
        </div>
        <div className="min-w-0 space-y-3">
            <div className="space-y-2 rounded-xl bg-slate-800 p-4">
                <strong className="text-cyan-300">{current ? Math.ceil(ply/2) + (ply%2 ? ". " : "… ") + current.san : t("Starting position", "Начална позиция")}
                    {finished && " · " + game.result}</strong>
                <p role="status" className="text-amber-200">{feedback}</p>
                {puzzle ? <>
                    <p>{guide.question}</p>
                    <div className="flex flex-wrap gap-2">{guide.choices.map(san =>
                        <button key={san} className={button} onClick={() => guess(san === next.san)}>{san}</button>)}</div>
                    <button className="underline" onClick={() => jump(ply+1)}>{t("Show move", "Покажи хода")}</button>
                </> : <p>{guide?.notes[ply] ?? (finished ? t("End of game", "Край на партията") :
                    ply === 0 && guide ? t("Play pauses at each note. Press Play again to continue or jump to the challenge.", "Играта спира при всяка бележка. Натисни „Пусни“ за продължение или премини направо към задачата.") :
                    ply%2 ? t("Black to move", "Черните са на ход") : t("White to move", "Белите са на ход"))}</p>}
            </div>
            {guide && !puzzle && <div className="flex flex-wrap gap-2">
                <button className="rounded-lg bg-amber-300 px-3 py-2 font-semibold text-slate-950" onClick={() => jump(guide.pause)}>
                    ★ {t("Try the move", "Открий хода")}</button>
                {Object.keys(guide.notes).map(Number).map(n => <button key={n} className={button} onClick={() => jump(n)}>
                    {Math.ceil(n/2)}{n%2 ? "." : "…"}
                </button>)}
            </div>}
            {!puzzle && <details>
                <summary className="cursor-pointer text-cyan-200">{t("All moves", "Всички ходове")}</summary>
                <div className="mt-2 flex max-h-56 flex-wrap gap-1 overflow-y-auto">{moves.map((m,i) =>
                    <button key={i} aria-pressed={ply === i+1} className="rounded p-2 text-sm hover:bg-slate-700 aria-pressed:bg-blue-700" onClick={() => jump(i+1)}>
                        {i%2 === 0 && (i/2+1)+"."}{m.san}
                    </button>)}</div>
            </details>}
        </div>
    </div>;
}

"use client";

import { recordStudentActivity } from "@/lib/recordStudentActivity";
import { useEffect, useEffectEvent, useId, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { useTranslations } from "next-intl";
import { Chessboard, defaultArrowOptions, type Arrow } from "react-chessboard";
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Eraser, FileUp, Pause, Pencil, Play, RefreshCw } from "lucide-react";
import LichessAnalysisLink from "@/components/LichessAnalysisLink";
import { cn } from "@/lib/utils";
import { fenAtPly, parseGameInput, type ViewerGame, type ViewerMove } from "@/lib/gameViewer";
import type { StudyPosition, StudyRating, StudyStep } from "@/lib/annotatedGame";

const DRAW_COLORS = [
    { key: "green", value: "#15781b" },
    { key: "red", value: "#d32f2f" },
    { key: "blue", value: "#1e5bd8" },
    { key: "yellow", value: "#e6a100" },
] as const;
type DrawColor = (typeof DRAW_COLORS)[number]["value"];

const STUDY_COLORS: Record<StudyRating, DrawColor> = {
    recommended: DRAW_COLORS[0].value,
    other: DRAW_COLORS[2].value,
    illegal: DRAW_COLORS[1].value,
};

const AUTOPLAY_MS = 1500;
const subscribe = () => () => {};

const control = "inline-flex h-11 min-w-11 items-center justify-center rounded-lg bg-gray-200 px-3 font-medium text-gray-900 hover:bg-gray-300 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-gray-700 dark:text-white dark:hover:bg-gray-600";

export default function GameViewer({ initialGame = null, initialOrientation = "white", study, keyMoves, scopeKeyboardShortcuts = false }: {
    initialGame?: ViewerGame | null;
    initialOrientation?: "white" | "black";
    study?: StudyPosition[];
    keyMoves?: { label: string; moves: { ply: number; label: string }[] };
    scopeKeyboardShortcuts?: boolean;
}) {
    const t = useTranslations("WatchGame");
    const common = useTranslations("Common");
    const boardId = useId();
    const mounted = useSyncExternalStore(subscribe, () => true, () => false);
    const [input, setInput] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [game, setGame] = useState<ViewerGame | null>(initialGame);
    const [editing, setEditing] = useState(!initialGame);
    const [ply, setPly] = useState(0);
    const [previewMove, setPreviewMove] = useState<StudyStep | null>(null);
    const [orientation, setOrientation] = useState(initialOrientation);
    const [playing, setPlaying] = useState(false);
    // Drawings: the board keeps right-click arrows itself; marks and pen arrows live here.
    const [drawColor, setDrawColor] = useState<DrawColor>(DRAW_COLORS[0].value);
    const [marks, setMarks] = useState<Record<string, string>>({});
    const [penArrows, setPenArrows] = useState<Arrow[]>([]);
    const [penMode, setPenMode] = useState(false);
    const [penStart, setPenStart] = useState<string | null>(null);
    const [boardKey, setBoardKey] = useState(0);
    const viewerRef = useRef<HTMLDivElement>(null);
    const boardRef = useRef<HTMLDivElement>(null);
    const moveListRef = useRef<HTMLDivElement>(null);

    const total = game?.moves.length ?? 0;
    const lastMove = game && ply > 0 ? game.moves[ply - 1] : null;
    const studyPosition = study?.[ply];
    const fen = previewMove?.fen ?? (game ? fenAtPly(game, ply) : null);
    const studyMove = previewMove ?? (studyPosition?.moveRating && lastMove
        ? { ...lastMove, rating: studyPosition.moveRating }
        : null);
    const arrows = studyMove
        ? [{ startSquare: studyMove.from, endSquare: studyMove.to, color: STUDY_COLORS[studyMove.rating] }, ...penArrows]
        : penArrows;

    function clearDrawings(remountBoard = true) {
        setMarks({});
        setPenArrows([]);
        setPenStart(null);
        if (remountBoard) setBoardKey(key => key + 1);
    }

    function goTo(next: number) {
        const target = Math.max(0, Math.min(total, next));
        if (target === ply && !previewMove) return;
        // The board clears its own right-click arrows when the position changes.
        clearDrawings(false);
        setPreviewMove(null);
        setPly(target);
    }

    function showPreview(move: StudyStep | null) {
        const selection = move?.key === previewMove?.key ? null : move;
        setPlaying(false);
        clearDrawings();
        setPreviewMove(selection);
        if (selection) boardRef.current?.scrollIntoView({ block: "nearest" });
    }

    function load(text: string) {
        const result = parseGameInput(text);
        if (!result.ok) {
            setError(result.reason === "empty" ? t("errorEmpty") : t("errorInvalid"));
            return;
        }
        recordStudentActivity({ action: "watch", subject: "" });
        setError(null);
        setGame(result.game);
        setPly(0);
        setPlaying(false);
        setEditing(false);
        setOrientation(result.game.moves.length === 0 && result.game.startFen.split(" ")[1] === "b" ? "black" : "white");
        clearDrawings();
    }

    async function loadFile(file: File | undefined) {
        if (!file) return;
        const text = await file.text();
        setInput(text);
        load(text);
    }

    // Keyboard: ←/→ step, ↑/Home first, ↓/End last, F flips. Ignored while typing.
    const onKey = useEffectEvent((event: KeyboardEvent) => {
        if (!game || event.ctrlKey || event.metaKey || event.altKey) return;
        if (scopeKeyboardShortcuts && !viewerRef.current?.contains(document.activeElement)) return;
        if ((event.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable=true]")) return;
        const step: Record<string, number> = { ArrowLeft: ply - 1, ArrowRight: ply + 1, ArrowUp: 0, Home: 0, ArrowDown: total, End: total };
        if (event.key in step) {
            event.preventDefault();
            setPlaying(false);
            goTo(step[event.key]);
        } else if (event.key.toLowerCase() === "f") {
            setOrientation(side => (side === "white" ? "black" : "white"));
        }
    });
    useEffect(() => {
        const listener = (event: KeyboardEvent) => onKey(event);
        window.addEventListener("keydown", listener);
        return () => window.removeEventListener("keydown", listener);
    }, []);

    const advance = useEffectEvent(() => {
        if (ply + 1 >= total) setPlaying(false);
        goTo(ply + 1);
    });
    useEffect(() => {
        if (!playing) return;
        const timer = setTimeout(advance, AUTOPLAY_MS);
        return () => clearTimeout(timer);
    }, [playing, ply]);

    // Keep the current move visible inside the move list without scrolling the page.
    useEffect(() => {
        const list = moveListRef.current;
        const active = list?.querySelector<HTMLElement>("[aria-current=true]");
        if (!list || !active) return;
        const top = active.offsetTop - list.offsetTop;
        if (top < list.scrollTop) list.scrollTop = top - 8;
        else if (top + active.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top + active.offsetHeight - list.clientHeight + 8;
    }, [ply, game]);

    function toggleMark(square: string) {
        setMarks(current => {
            const next = { ...current };
            if (next[square] === drawColor) delete next[square];
            else next[square] = drawColor;
            return next;
        });
    }

    function onPenClick(square: string) {
        if (!penStart) {
            setPenStart(square);
            return;
        }
        if (penStart === square) toggleMark(square);
        else setPenArrows(current => {
            const existing = current.find(arrow => arrow.startSquare === penStart && arrow.endSquare === square);
            const others = current.filter(arrow => arrow !== existing);
            return existing?.color === drawColor ? others : [...others, { startSquare: penStart, endSquare: square, color: drawColor }];
        });
        setPenStart(null);
    }

    const squareStyles: Record<string, CSSProperties> = {};
    if (lastMove && !previewMove) {
        squareStyles[lastMove.from] = { backgroundColor: "rgba(155, 199, 0, 0.41)" };
        squareStyles[lastMove.to] = { backgroundColor: "rgba(155, 199, 0, 0.41)" };
    }
    for (const [square, color] of Object.entries(marks)) {
        squareStyles[square] = {
            ...squareStyles[square],
            backgroundImage: `radial-gradient(circle, transparent 56%, ${color}cc 58%, ${color}cc 68%, transparent 70%)`,
        };
    }
    if (penStart) squareStyles[penStart] = { ...squareStyles[penStart], boxShadow: `inset 0 0 0 4px ${drawColor}` };

    const headers = game?.headers ?? {};
    const player = (side: "White" | "Black") => (
        <div className="flex items-center justify-between gap-2 rounded-lg bg-gray-100 px-3 py-2 dark:bg-gray-800">
            <span className="flex min-w-0 items-center gap-2">
                <span aria-hidden="true" className={cn("h-3.5 w-3.5 shrink-0 rounded-full border", side === "White" ? "border-gray-400 bg-white" : "border-gray-900 bg-gray-900 dark:border-gray-400")} />
                <span className="truncate font-semibold text-gray-900 dark:text-white">{headers[side] ?? common(side === "White" ? "white" : "black")}</span>
                {headers[`${side}Elo`] && <span className="text-sm text-gray-500 dark:text-gray-400">({headers[`${side}Elo`]})</span>}
            </span>
            {ply === total && !previewMove && headers.Result && headers.Result !== "*" && <span className="font-mono text-sm font-bold text-gray-700 dark:text-gray-200">{resultFor(headers.Result, side)}</span>}
        </div>
    );
    const comment = ply === 0 ? game?.startComment : lastMove?.comment;
    const studyT = useTranslations("LogicalChess");
    const commentary = comment && (
        <p className="whitespace-pre-line rounded-lg border-l-4 border-amber-400 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
            {studyPosition ? studyPosition.note.map((part, index) => typeof part === "string" ? part : (
                <button key={index} type="button"
                    aria-pressed={previewMove?.key === part.move.key}
                    title={studyT(part.move.rating)}
                    onClick={() => showPreview(part.move)}
                    className="inline cursor-pointer rounded-sm px-0.5 font-medium text-blue-800 underline decoration-blue-400 underline-offset-2 hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-blue-600 aria-pressed:bg-blue-200 dark:text-blue-200 dark:hover:bg-blue-950 dark:aria-pressed:bg-blue-900">
                    {part.text}
                </button>
            )) : comment}
        </p>
    );
    const details = [headers.Event, headers.Site?.startsWith("http") ? null : headers.Site, headers.Date?.replace(/\.\?\?/g, ""), headers.Round && t("round", { round: headers.Round })].filter(Boolean);

    return (
        <div ref={viewerRef} tabIndex={scopeKeyboardShortcuts ? 0 : undefined}
            role={scopeKeyboardShortcuts ? "group" : undefined} aria-label={scopeKeyboardShortcuts ? t("controls") : undefined}
            className="space-y-5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600">
            {editing || !game ? (
                <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-800/60">
                    <label htmlFor="watch-game-input" className="block font-semibold text-gray-900 dark:text-white">{t("inputLabel")}</label>
                    <textarea
                        id="watch-game-input"
                        value={input}
                        onChange={event => setInput(event.target.value)}
                        rows={6}
                        spellCheck={false}
                        placeholder={t("inputPlaceholder")}
                        aria-describedby={error ? "watch-game-error" : "watch-game-hint"}
                        className="w-full rounded-lg border border-gray-300 bg-white p-3 font-mono text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-white"
                    />
                    {error ? <p id="watch-game-error" role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">{error}</p>
                        : <p id="watch-game-hint" className="text-sm text-gray-500 dark:text-gray-400">{t("inputHint")}</p>}
                    <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => load(input)} className="rounded-lg bg-blue-600 px-5 py-2 font-semibold text-white hover:bg-blue-700">{t("load")}</button>
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-gray-200 px-4 py-2 font-medium text-gray-900 hover:bg-gray-300 dark:bg-gray-700 dark:text-white dark:hover:bg-gray-600">
                            <FileUp className="h-4 w-4" aria-hidden="true" />{t("uploadFile")}
                            <input type="file" accept=".pgn,.txt,application/x-chess-pgn,text/plain" className="sr-only" onChange={event => { void loadFile(event.target.files?.[0]); event.target.value = ""; }} />
                        </label>
                        {game && <button type="button" onClick={() => { setEditing(false); setError(null); }} className="rounded-lg px-4 py-2 font-medium text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700">{t("backToGame")}</button>}
                    </div>
                </section>
            ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="min-w-0 text-sm text-gray-600 dark:text-gray-300">{details.join(" · ")}</p>
                    {!initialGame && <button type="button" onClick={() => setEditing(true)} className="rounded-lg bg-gray-200 px-4 py-2 text-sm font-medium text-gray-900 hover:bg-gray-300 dark:bg-gray-700 dark:text-white dark:hover:bg-gray-600">{t("loadAnother")}</button>}
                </div>
            )}

            {game && fen && (
                <div className="grid gap-5 lg:grid-cols-[minmax(0,640px)_minmax(0,1fr)]">
                    <div className={cn("space-y-2", studyPosition && "lg:sticky lg:top-4 lg:self-start")}>
                        {player(orientation === "white" ? "Black" : "White")}
                        <div ref={boardRef} className="aspect-square w-full" onContextMenu={event => event.preventDefault()}>
                            {mounted ? (
                                <Chessboard
                                    key={boardKey}
                                    options={{
                                        id: boardId,
                                        position: fen,
                                        boardOrientation: orientation,
                                        allowDragging: false,
                                        squareStyles,
                                        arrows,
                                        arrowOptions: { ...defaultArrowOptions, color: drawColor, secondaryColor: DRAW_COLORS[1].value, tertiaryColor: DRAW_COLORS[2].value, opacity: 0.8 },
                                        clearArrowsOnClick: !penMode,
                                        animationDurationInMs: 200,
                                        onSquareRightClick: ({ square }) => toggleMark(square),
                                        onSquareClick: ({ square }) => {
                                            if (penMode) onPenClick(square);
                                            else if (Object.keys(marks).length || penArrows.length) clearDrawings(false);
                                        },
                                    }}
                                />
                            ) : (
                                <div className="flex h-full items-center justify-center bg-gray-100 dark:bg-gray-800"><p className="text-gray-500">{common("loadingBoard")}</p></div>
                            )}
                        </div>
                        {player(orientation === "white" ? "White" : "Black")}
                    </div>

                    <div className="flex min-w-0 flex-col gap-4">
                        <nav aria-label={t("controls")} className="flex flex-wrap items-center gap-2">
                            <button type="button" className={control} onClick={() => { setPlaying(false); goTo(0); }} disabled={ply === 0} aria-label={t("first")} title={t("first")}><ChevronFirst className="h-5 w-5" aria-hidden="true" /></button>
                            <button type="button" className={control} onClick={() => { setPlaying(false); goTo(ply - 1); }} disabled={ply === 0} aria-label={t("previous")} title={t("previous")}><ChevronLeft className="h-5 w-5" aria-hidden="true" /></button>
                            <button type="button" className={control} onClick={() => { if (ply >= total) goTo(0); setPlaying(value => !value); }} disabled={total === 0} aria-label={playing ? t("pause") : t("autoplay")} title={playing ? t("pause") : t("autoplay")}>{playing ? <Pause className="h-5 w-5" aria-hidden="true" /> : <Play className="h-5 w-5" aria-hidden="true" />}</button>
                            <button type="button" className={control} onClick={() => { setPlaying(false); goTo(ply + 1); }} disabled={ply >= total} aria-label={t("next")} title={t("next")}><ChevronRight className="h-5 w-5" aria-hidden="true" /></button>
                            <button type="button" className={control} onClick={() => { setPlaying(false); goTo(total); }} disabled={ply >= total} aria-label={t("last")} title={t("last")}><ChevronLast className="h-5 w-5" aria-hidden="true" /></button>
                            <button type="button" className={cn(control, "gap-2")} onClick={() => setOrientation(side => (side === "white" ? "black" : "white"))} title={t("flipShortcut")}><RefreshCw className="h-4 w-4" aria-hidden="true" />{t("flip")}</button>
                        </nav>
                        {keyMoves && (
                            <nav aria-label={keyMoves.label} className="flex flex-wrap gap-2">
                                {keyMoves.moves.map(move => (
                                    <button key={move.ply} type="button" aria-pressed={ply === move.ply && !previewMove}
                                        onClick={() => { setPlaying(false); goTo(move.ply); }}
                                        className="min-h-10 rounded-md border border-blue-200 px-3 py-1 text-left text-sm font-medium text-blue-900 hover:bg-blue-50 aria-pressed:bg-blue-100 dark:border-blue-800 dark:text-blue-100 dark:hover:bg-blue-950 dark:aria-pressed:bg-blue-900">
                                        {move.label}
                                    </button>
                                ))}
                            </nav>
                        )}
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                            <p className="text-sm text-gray-500 dark:text-gray-400" aria-live="polite">
                                {total === 0 ? t("positionOnly") : ply === 0 ? t("startPosition", { total }) : t("moveProgress", { move: moveLabel(game.moves[ply - 1]), ply, total })}
                            </p>
                            {studyPosition && (
                                <button type="button" onClick={() => showPreview(null)} disabled={!previewMove}
                                    className="text-sm font-medium text-blue-700 hover:underline disabled:invisible dark:text-blue-300">
                                    {studyT("returnToGame")}
                                </button>
                            )}
                        </div>
                        {!!studyPosition?.lines.length && <StudyVariations lines={studyPosition.lines} selected={previewMove} onSelect={showPreview} />}
                        {studyPosition && commentary}

                        {total > 0 && <MoveList moves={game.moves} ply={ply} onSelect={next => { setPlaying(false); goTo(next); }} listRef={moveListRef} label={t("moves")} />}

                        {!studyPosition && commentary}

                        <section aria-label={t("drawTitle")} className="space-y-3 rounded-xl border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-800/60">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-semibold text-gray-900 dark:text-white">{t("drawTitle")}</span>
                                <div role="radiogroup" aria-label={t("drawColor")} className="flex gap-1.5">
                                    {DRAW_COLORS.map(color => (
                                        <button key={color.key} type="button" role="radio" aria-checked={drawColor === color.value} aria-label={t(`color_${color.key}`)} title={t(`color_${color.key}`)}
                                            onClick={() => setDrawColor(color.value)}
                                            className={cn("h-8 w-8 rounded-full border-2", drawColor === color.value ? "border-gray-900 ring-2 ring-offset-2 ring-gray-900 dark:border-white dark:ring-white dark:ring-offset-gray-800" : "border-transparent")}
                                            style={{ backgroundColor: color.value }} />
                                    ))}
                                </div>
                                <button type="button" aria-pressed={penMode} onClick={() => { setPenMode(value => !value); setPenStart(null); }}
                                    className={cn("inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium", penMode ? "bg-blue-600 text-white" : "bg-gray-200 text-gray-900 hover:bg-gray-300 dark:bg-gray-700 dark:text-white dark:hover:bg-gray-600")}>
                                    <Pencil className="h-4 w-4" aria-hidden="true" />{t("pen")}
                                </button>
                                <button type="button" onClick={() => clearDrawings()} className="inline-flex items-center gap-1.5 rounded-lg bg-gray-200 px-3 py-1.5 text-sm font-medium text-gray-900 hover:bg-gray-300 dark:bg-gray-700 dark:text-white dark:hover:bg-gray-600">
                                    <Eraser className="h-4 w-4" aria-hidden="true" />{t("clearDrawings")}
                                </button>
                            </div>
                            <p className="text-xs text-gray-500 dark:text-gray-400">{penMode ? t("penHint") : t("drawHint")}</p>
                        </section>

                        <div><LichessAnalysisLink fen={fen} orientation={orientation} /></div>
                        <p className="hidden text-xs text-gray-500 lg:block dark:text-gray-400">{t("keyboardHint")}</p>
                    </div>
                </div>
            )}
        </div>
    );
}

function StudyVariations({ lines, selected, onSelect }: {
    lines: StudyPosition["lines"];
    selected: StudyStep | null;
    onSelect: (move: StudyStep) => void;
}) {
    const variationT = useTranslations("LogicalChess");

    return (
        <section aria-label={variationT("variations")} className="space-y-2 rounded-xl border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-800/60">
            <h2 className="font-semibold text-gray-900 dark:text-white">{variationT("variations")}</h2>
            {lines.map((line, lineIndex) => (
                <div key={lineIndex} className="flex flex-wrap gap-1">
                    {line.map(move => {
                        const { key, label, rating } = move;
                        const active = selected?.key === key;
                        return (
                            <button key={key} type="button" aria-pressed={active}
                                aria-label={`${label} · ${variationT(rating)}`} title={variationT(rating)}
                                onClick={() => onSelect(move)}
                                className={cn(
                                    "rounded border-b-2 px-2 py-1 font-mono text-sm text-gray-900 dark:text-gray-100",
                                    active ? "bg-gray-200 ring-1 ring-gray-500 dark:bg-gray-700" : "hover:bg-gray-100 dark:hover:bg-gray-700",
                                )}
                                style={{ borderColor: STUDY_COLORS[rating] }}>
                                {label}
                            </button>
                        );
                    })}
                </div>
            ))}
        </section>
    );
}

function moveLabel(move: ViewerMove) {
    return `${move.moveNumber}${move.color === "w" ? "." : "..."} ${move.san}`;
}

function resultFor(result: string, side: "White" | "Black") {
    const [white, black] = result.split("-");
    return side === "White" ? white : black;
}

function MoveList({ moves, ply, onSelect, listRef, label }: {
    moves: ViewerMove[];
    ply: number;
    onSelect: (ply: number) => void;
    listRef: React.RefObject<HTMLDivElement | null>;
    label: string;
}) {
    const rows: { number: number; white?: number; black?: number }[] = [];
    moves.forEach((move, index) => {
        const last = rows.at(-1);
        if (move.color === "w" || !last || last.number !== move.moveNumber) rows.push({ number: move.moveNumber });
        rows.at(-1)![move.color === "w" ? "white" : "black"] = index + 1;
    });
    const cell = (moveIndex?: number) => moveIndex === undefined
        ? <span className="px-2 py-1 text-gray-400">…</span>
        : <button type="button" onClick={() => onSelect(moveIndex)} aria-current={moveIndex === ply} aria-label={moveLabel(moves[moveIndex - 1])}
            className={cn("rounded px-2 py-1 text-left font-medium", moveIndex === ply ? "bg-blue-600 text-white" : "text-gray-900 hover:bg-gray-100 dark:text-gray-100 dark:hover:bg-gray-700")}>
            {moves[moveIndex - 1].san}
        </button>;
    return (
        <div ref={listRef} role="list" aria-label={label} className="relative max-h-72 overflow-y-auto rounded-xl border border-gray-200 bg-white p-2 lg:max-h-96 dark:border-gray-700 dark:bg-gray-800/60">
            {rows.map(row => (
                <div key={`${row.number}-${row.white ?? row.black}`} role="listitem" className="grid grid-cols-[3rem_1fr_1fr] items-center gap-1 font-mono text-sm">
                    <span className="pr-1 text-right text-gray-500 dark:text-gray-400">{row.number}.</span>
                    {cell(row.white)}
                    {row.black !== undefined ? cell(row.black) : <span />}
                </div>
            ))}
        </div>
    );
}

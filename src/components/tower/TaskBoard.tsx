"use client";

import { useState, type CSSProperties } from "react";
import { Chessboard } from "react-chessboard";
import { MAX_CAPTURES } from "@/lib/soloChess";
import { covered, solution, targets, type TowerTask } from "@/lib/tower";
import { cn } from "@/lib/utils";
import type { Dispatch } from "./parts";
import styles from "./tower.module.css";

const LIGHT = "#f1eafb", DARK = "#a18bc9", GOLD = "#ffd34d", WRONG = "#f08a80", LAST = "#9ad0ea";

// The side at the bottom of the board. The samodiva's trick turns it around.
export function boardSide(task: TowerTask): "white" | "black" {
    const side = task.type === "quiz" ? task.asks[task.step].fen.split(" ")[1] : "side" in task ? task.side : "w";
    return (side === "b") !== (task.trick === "turn") ? "black" : "white";
}

type Men = Record<string, { pieceType: string }>;
function piecesOf(task: TowerTask): Men {
    if (task.type === "find") return {};
    if (task.type === "solo") return Object.fromEntries(task.men.map(man => [man.square, { pieceType: `w${man.piece}` }]));
    const men: Men = {};
    (task.type === "quiz" ? task.asks[task.step].fen : task.fen).split(" ")[0].split("/").forEach((row, index) => {
        let file = 0;
        for (const mark of row) {
            if (/\d/.test(mark)) file += Number(mark);
            else men["abcdefgh"[file++] + (8 - index)] = { pieceType: (mark === mark.toUpperCase() ? "w" : "b") + mark.toUpperCase() };
        }
    });
    return men;
}

function Cloud({ dark }: { dark: boolean }) {
    return (
        <svg aria-hidden data-testid="cloud" viewBox="0 0 100 100" className="fx-fade pointer-events-none absolute inset-[6%] h-[88%] w-[88%]">
            <path d="M26 76a18 18 0 0 1-2-36 22 22 0 0 1 40-8 19 19 0 0 1 14 14 15 15 0 0 1 0 30z" fill={dark ? "#4a4560" : "#fff"} stroke="#2b1b3d" strokeWidth="4" />
        </svg>
    );
}

// One board for every kind of task. It shows the moves that are allowed and asks the rules about the rest.
export default function TaskBoard({ task, letters, busy, dispatch }: { task: TowerTask; letters: boolean; busy: boolean; dispatch: Dispatch }) {
    const men = piecesOf(task), key = Object.entries(men).map(([square, { pieceType }]) => square + pieceType).join();
    // A picked piece belongs to one position only.
    const [picked, setPicked] = useState({ square: "", key: "" });
    const from = picked.key === key && !task.done && !busy ? picked.square : "";
    const goals = targets(task, from), clouds = covered(task);
    const help = task.lost || task.help > 0 ? solution(task) : { from: "", to: "" };
    const last = "last" in task ? task.last : [];

    const move = (start: string, end: string) => { setPicked({ square: "", key: "" }); dispatch({ type: "move", from: start, to: end }); };
    function tap(square: string) {
        if (busy || task.done || task.type === "quiz") return;
        if (task.waits) dispatch({ type: "touch" });
        if (task.type === "find") dispatch({ type: "square", square });
        else if (goals.includes(square)) move(from, square);
        else setPicked({ square: square !== from && targets(task, square).length ? square : "", key });
    }
    const paint = (square: string): CSSProperties => {
        if (square === task.wrong) return { backgroundColor: WRONG };
        if (square === from || square === help.from || (square === help.to && (task.lost || task.help > 1))) return { backgroundColor: GOLD };
        return last.includes(square) ? { backgroundColor: LAST } : {};
    };
    return (
        <Chessboard
            options={{
                id: "tower",
                position: men,
                boardOrientation: boardSide(task),
                showNotation: letters,
                lightSquareStyle: { backgroundColor: LIGHT },
                darkSquareStyle: { backgroundColor: DARK },
                allowDrawingArrows: false,
                allowDragging: !busy && !task.done && task.type !== "quiz" && task.type !== "find",
                canDragPiece: ({ square }) => !!square && targets(task, square).length > 0,
                onSquareClick: ({ square }) => tap(square),
                onPieceDrop: ({ sourceSquare, targetSquare }) => {
                    if (busy || !targetSquare || !targets(task, sourceSquare).includes(targetSquare)) return false;
                    move(sourceSquare, targetSquare);
                    // The rules decide whether the piece stays there.
                    return false;
                },
                squareRenderer: ({ square, children }) => {
                    const man = men[square], hidden = clouds && !!man && square !== from, goal = goals.includes(square);
                    const left = task.type === "solo" && man ? MAX_CAPTURES - (task.men.find(item => item.square === square)?.captures ?? 0) : 0;
                    return (
                        <div style={paint(square)} className="relative h-full w-full">
                            <div className={cn("h-full w-full", hidden && "opacity-0")}>{children}</div>
                            {hidden && <Cloud dark={man.pieceType[0] === "b"} />}
                            {goal && <span aria-hidden data-testid="goal" className={cn(styles["fx-beat"], "pointer-events-none absolute rounded-full", man ? "inset-[4%] border-[5px] border-[#16803c]" : "inset-[33%] border-2 border-white bg-[#16803c]")} />}
                            {left > 0 && !hidden && <span aria-hidden className="pointer-events-none absolute right-[5%] top-[5%] flex gap-0.5">{Array.from({ length: left }, (_, index) => <span key={index} className="h-2 w-2 rounded-full border border-white bg-[#ff7a1a]" />)}</span>}
                        </div>
                    );
                },
            }}
        />
    );
}

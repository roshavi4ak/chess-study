import type { LessonIdea } from "@/lib/microLessons";

const center = (square: string) => ({ x: square.charCodeAt(0) - 96.5, y: 8.5 - Number(square[1]) });
const COLORS = { attack: "#dc2626", guard: "#16a34a" } as const;
const LINKS_PER_SQUARE = 2.4;

// Draws the idea of a lesson on the board: beams for attacks, a chain for a pin and a door for a discovered attack.
export default function LessonIdeaOverlay({ idea }: { idea: LessonIdea }) {
    return (
        <svg viewBox="0 0 8 8" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full">
            {idea.door && (() => {
                const { x, y } = center(idea.door.square);
                return (
                    <g data-idea="door" data-open={idea.door.open}>
                        <rect x={x - 0.46} y={y - 0.46} width={0.92} height={0.92} rx={0.06} fill="none" stroke="#78350f" strokeWidth={0.08} />
                        <g className={idea.door.open ? "fx-door" : undefined} style={{ transformOrigin: "0% 50%" }}>
                            <rect x={x - 0.42} y={y - 0.42} width={0.84} height={0.84} fill="#b45309" opacity={idea.door.open ? 0.8 : 0.4} />
                            <circle cx={x + 0.3} cy={y} r={0.06} fill="#fde68a" />
                        </g>
                    </g>
                );
            })()}
            {idea.lines.map(({ from, to, kind }) => {
                const start = center(from), end = center(to);
                if (kind === "chain") {
                    const dx = end.x - start.x, dy = end.y - start.y, length = Math.hypot(dx, dy);
                    const count = Math.max(2, Math.round(length * LINKS_PER_SQUARE)), angle = (Math.atan2(dy, dx) * 180) / Math.PI;
                    return (
                        <g key={from + to} data-idea="chain">
                            {Array.from({ length: count }, (_, index) => {
                                const part = (index + 0.5) / count;
                                return (
                                    <g key={index} transform={`translate(${start.x + dx * part} ${start.y + dy * part}) rotate(${angle})`}>
                                        <ellipse className="fx-link" style={{ animationDelay: `${index * 90}ms` }} rx={length / count * 0.62} ry={index % 2 ? 0.05 : 0.13} fill="none" stroke="#475569" strokeWidth={0.075} />
                                    </g>
                                );
                            })}
                        </g>
                    );
                }
                return (
                    <g key={from + to} data-idea={kind} stroke={COLORS[kind]} strokeLinecap="round" fill="none">
                        <line className="fx-draw" pathLength={1} x1={start.x} y1={start.y} x2={end.x} y2={end.y} strokeWidth={0.26} opacity={0.35} />
                        <line className="fx-draw" pathLength={1} x1={start.x} y1={start.y} x2={end.x} y2={end.y} strokeWidth={0.08} opacity={0.9} />
                        <circle className="fx-link" style={{ animationDelay: "0.6s" }} cx={end.x} cy={end.y} r={0.44} strokeWidth={0.07} />
                    </g>
                );
            })}
        </svg>
    );
}

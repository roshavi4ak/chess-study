import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { loadContestResults, toCsv } from "@/lib/contestResults";
import { locales } from "@/i18n/navigation";

// Spreadsheet downloads of a contest for its club's coaches: ?type=results (one row per child and puzzle) or ?type=mistakes.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const results = await loadContestResults(id);
    if (!results) return new NextResponse("Not found", { status: 404 });
    const url = new URL(request.url);
    const requested = url.searchParams.get("locale") ?? "";
    const locale = (locales as readonly string[]).includes(requested) ? requested : "bg";
    const t = await getTranslations({ locale, namespace: "Contest" });
    const type = url.searchParams.get("type") === "mistakes" ? "mistakes" : "results";
    const stamp = (results.startsAt ?? results.createdAt).slice(0, 10);

    let rows: unknown[][];
    if (type === "mistakes") {
        rows = [[t("colName"), t("colPuzzle"), t("colPuzzleId"), t("colRating"), t("colAttempt"), t("colPlayed"), t("colExpected"), "FEN", t("colAt")]];
        const puzzles = new Map(results.puzzles.map(puzzle => [puzzle.index, puzzle]));
        for (const mistake of results.mistakes) {
            const puzzle = puzzles.get(mistake.index);
            rows.push([mistake.student, mistake.index + 1, puzzle?.name ?? "", puzzle?.rating ?? "", mistake.attempt, mistake.playedSan, mistake.expectedSan, mistake.fen, mistake.at]);
        }
    } else {
        rows = [[t("colPlace"), t("colName"), t("colClean"), t("colSolved"), t("colTries"), t("colTimeSeconds"),
            ...results.tasks.map(task => t("taskShort", { number: task.index + 1 }) + " · " + t(`kind_${task.kind}`))]];
        for (const row of results.rows) {
            rows.push([row.place, row.name, row.clean, row.solved, row.tries, row.lastCleanMs === null ? "" : Math.round(row.lastCleanMs / 1000),
                ...row.cells.map(cell => !cell || cell.tries === 0 ? "" : cell.solved ? (cell.mistakes === 0 ? "✓" : `✓ ${cell.tries}`) : `✗ ${cell.mistakes}`)]);
        }
    }
    return new NextResponse(toCsv(rows), {
        headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="contest-${stamp}-${type}.csv"`,
            "Cache-Control": "no-store",
        },
    });
}

import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import GameViewer from "@/components/GameViewer";
import { Link } from "@/i18n/navigation";
import { clubStudentsWhere, getCoachContext } from "@/lib/clubAccess";
import { prisma } from "@/lib/db";
import { getGameHistoryLabels } from "@/lib/gameHistory";
import { replayGameMoves } from "@/lib/gameRecording";
import { viewerGameFromChess } from "@/lib/gameViewer";

export default async function StudentGamePage({ params }: { params: Promise<{ id: string; gameId: string }> }) {
    const { id, gameId } = await params;
    const coach = await getCoachContext();
    if (!coach) redirect("/dashboard");
    const [game, t, labels] = await Promise.all([
        prisma.gameRecord.findFirst({
            where: { id: gameId, userId: id, user: clubStudentsWhere(coach.clubId), source: { in: ["animal", "lichess-ai"] } },
            include: { user: { select: { name: true } } },
        }),
        getTranslations("GameHistory"),
        getGameHistoryLabels(),
    ]);
    if (!game?.startFen) notFound();

    const student = game.user.name ?? "?";
    const opponent = labels.opponent(game);
    const white = game.playerColor === "WHITE";
    const result = game.result === "draw" ? "1/2-1/2"
        : game.result === "win" || game.result === "loss" ? (white === (game.result === "win") ? "1-0" : "0-1") : "*";
    const viewerGame = viewerGameFromChess(replayGameMoves(game.moves, game.startFen), {
        White: white ? student : opponent,
        Black: white ? opponent : student,
        Result: result,
    });
    return (
        <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
            <Link href={`/coach/students/${id}#games`} prefetch={false} className="text-blue-600 underline dark:text-blue-400">← {t("title")}</Link>
            <header className="space-y-2">
                <h1 className="text-2xl font-bold">{t("versus", { student, opponent })}</h1>
                <p className="text-sm text-gray-600 dark:text-gray-300">{labels.result(game)}</p>
                {game.lichessGameId && (
                    <a href={`https://lichess.org/${game.lichessGameId}/${white ? "white" : "black"}`} target="_blank" rel="noreferrer"
                        className="text-sm text-blue-600 underline dark:text-blue-400">{t("openLichess")}</a>
                )}
            </header>
            <GameViewer key={game.id} initialGame={viewerGame} initialOrientation={white ? "white" : "black"} />
        </main>
    );
}

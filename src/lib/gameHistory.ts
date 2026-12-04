import { getTranslations } from "next-intl/server";

export async function getGameHistoryLabels() {
    const [t, bots] = await Promise.all([getTranslations("GameHistory"), getTranslations("Bots")]);
    return {
        opponent(game: { source: string | null; opponentId: string | null; opponentName: string | null }) {
            if (game.source === "animal" && game.opponentId && bots.has(`${game.opponentId}Name`)) return bots(`${game.opponentId}Name`);
            if (game.source === "lichess-ai" && game.opponentId) return t("lichessAi", { level: game.opponentId });
            return game.opponentName ?? "?";
        },
        result(game: { status: string | null; result: string | null }) {
            if (game.result && t.has(`result_${game.result}`)) return t(`result_${game.result}`);
            if (game.status === "playing") return t("unfinished");
            if (game.status === "aborted" || game.status === "noStart") return t("aborted");
            return game.result ?? "—";
        },
    };
}

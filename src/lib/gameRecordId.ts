import { createHash } from "node:crypto";

export function gameRecordId(userId: string, source: "animal" | "lichess-ai", gameId: string) {
    return "game_" + createHash("sha256").update(JSON.stringify([userId, source, gameId])).digest("hex");
}

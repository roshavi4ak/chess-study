import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { validateGameSnapshot } from "@/lib/gameRecording";
import { gameRecordId } from "@/lib/gameRecordId";

export async function PUT(request: Request) {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) return new Response(null, { status: 401 });

    let data: ReturnType<typeof validateGameSnapshot>;
    let gameId: string;
    try {
        const body = await request.text();
        if (body.length > 150_000) return new Response(null, { status: 413 });
        const snapshot = JSON.parse(body);
        data = validateGameSnapshot(snapshot);
        gameId = snapshot.gameId;
    } catch {
        return new Response(null, { status: 400 });
    }

    // A stable row id lets retries and overlapping requests target the same game.
    const id = gameRecordId(userId, data.source, gameId);
    await prisma.$transaction([
        prisma.gameRecord.createMany({ data: { id, userId, ...data }, skipDuplicates: true }),
        prisma.gameRecord.updateMany({
            where: {
                id, userId, status: "playing",
                playerColor: data.playerColor, opponentId: data.opponentId, startFen: data.startFen,
                revision: data.status === "playing" ? { lt: data.revision } : undefined,
            },
            data: { moves: data.moves, revision: data.revision, status: data.status, result: data.result },
        }),
    ]);
    return new Response(null, { status: 204 });
}

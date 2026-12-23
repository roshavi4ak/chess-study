import { getViewer } from "@/lib/clubAccess";
import { isClubPlayer } from "@/lib/accountRoles";
import { prisma } from "@/lib/db";
import { activityAction, activityPage } from "@/lib/studentActivity";

export async function POST(request: Request) {
    if (request.headers.get("sec-fetch-site") === "cross-site" || request.headers.get("content-type") !== "application/json") {
        return new Response(null, { status: 415 });
    }
    const viewer = await getViewer();
    if (!viewer) return new Response(null, { status: 401 });
    if (!isClubPlayer(viewer.role)) return new Response(null, { status: 204 });

    const body = await request.text();
    if (body.length > 1024) return new Response(null, { status: 413 });
    let input: { id?: unknown; path?: unknown; action?: unknown; subject?: unknown } | null;
    try {
        input = JSON.parse(body);
    } catch {
        return new Response(null, { status: 400 });
    }
    const id = input?.id;
    if (typeof id !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)) {
        return new Response(null, { status: 400 });
    }
    const page = typeof input?.path === "string" ? activityPage(input.path) : null;
    const event = page ? { ...page, status: "viewed" }
        : typeof input?.action === "string" && typeof input.subject === "string" ? activityAction(input.action, input.subject) : null;
    if (!event) return new Response(null, { status: 400 });

    const userId = viewer.id;
    const write = { data: { ...event, id, userId }, skipDuplicates: true };
    if (event.page !== "/openings" || !event.subject) {
        if (event.subject && event.page === "/puzzles") {
            const puzzle = await prisma.puzzle.findUnique({ where: { name: event.subject }, select: { id: true } });
            if (!puzzle) return new Response(null, { status: 404 });
        }
        await prisma.studentActivityEvent.createMany(write);
        return new Response(null, { status: 204 });
    }
    await prisma.$transaction(async tx => {
        const opening = await tx.opening.findUnique({ where: { id: event.subject }, select: { id: true } });
        if (!opening) return;
        const { count } = await tx.studentActivityEvent.createMany(write);
        if (!count) return;
        const lastViewedAt = new Date();
        const completed = event.status === "COMPLETED";
        await tx.openingProgress.upsert({
            where: { userId_openingId: { userId, openingId: opening.id } },
            create: { userId, openingId: opening.id, lastViewedAt, viewCount: completed ? 0 : 1, completed },
            update: { lastViewedAt, ...(completed ? { completed } : { viewCount: { increment: 1 } }) },
        });
    });
    return new Response(null, { status: 204 });
}

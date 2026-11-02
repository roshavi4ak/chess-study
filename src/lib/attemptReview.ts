import { prisma } from "@/lib/db";
import { clubStudentsWhere } from "@/lib/clubScope";
import { readMoveErrors } from "@/lib/attemptMoves";
import type { ReviewAttempt } from "@/components/AttemptReview";

// Scope every attempt to current club membership, including links copied from another profile.
export async function loadPuzzleMistakes(puzzleId: string, clubId: string): Promise<ReviewAttempt[]> {
    const rows = await prisma.puzzleAttempt.findMany({
        where: { puzzleId, success: false, user: clubStudentsWhere(clubId) },
        select: { id: true, success: true, moveErrors: true, createdAt: true, user: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
    });
    return rows.map(row => ({ id: row.id, student: row.user.name ?? "?", at: row.createdAt.toISOString(), success: row.success,
        errors: row.moveErrors === null ? null : readMoveErrors(row.moveErrors) }));
}

export function activityReviewHref(studentId: string, type: "puzzle" | "practice" | "play", attemptId: string) {
    return `/coach/students/${encodeURIComponent(studentId)}/activity/${type}/${encodeURIComponent(attemptId)}`;
}

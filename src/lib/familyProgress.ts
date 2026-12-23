import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { studentActivityRows, type DashboardActivity } from "@/lib/coachDashboardData";
import { familyAccountFields, familyLinkRoles } from "@/lib/familyLinks";
import { sofiaDay } from "@/lib/reviewSchedule";
import { loadStudentHomework } from "@/lib/studentHomework";

type FamilyActivity = Pick<DashboardActivity, "id" | "source" | "kind" | "status" | "createdAt">;

export async function loadFamilyProgress(parentId: string, linkId: string) {
    return prisma.$transaction(async database => {
        const link = await database.familyLink.findFirst({
            where: { id: linkId, parentId, approvedAt: { not: null }, ...familyLinkRoles },
            select: { student: { select: familyAccountFields } },
        });
        if (!link) return null;

        const now = new Date();
        const [{ items }, activity] = await Promise.all([
            loadStudentHomework(link.student.id, sofiaDay(now), database),
            database.$queryRaw<FamilyActivity[]>`
                SELECT id, source, kind, status, "createdAt"
                FROM (${studentActivityRows([link.student.id], null, now)}) activity
                ORDER BY "createdAt" DESC, source, id DESC
                LIMIT 30
            `,
        ]);
        return { student: link.student, homework: items, activity };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

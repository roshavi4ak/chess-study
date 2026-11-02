import { notFound, redirect } from "next/navigation";
import { getAssignmentForEdit, getAssignmentOptions } from "@/app/actions/assignments";
import { clubStudentsWhere, getCoachContext } from "@/lib/clubAccess";
import { prisma } from "@/lib/db";
import { sofiaDay } from "@/lib/reviewSchedule";
import AssignmentForm from "@/components/AssignmentForm";

export default async function EditAssignmentPage({ params }: { params: Promise<{ id: string; locale: string }> }) {
    const { id, locale } = await params;
    const coach = await getCoachContext();
    if (!coach) redirect(`/${locale}/dashboard`);
    const [assignment, options, students] = await Promise.all([
        getAssignmentForEdit(id),
        getAssignmentOptions(),
        prisma.user.findMany({ where: clubStudentsWhere(coach.clubId), select: { id: true, name: true }, orderBy: { name: "asc" } }),
    ]);
    if (!assignment) notFound();
    const tags = assignment.kind === "PUZZLE_THEME" && assignment.tag && !options.tags.includes(assignment.tag) ? [assignment.tag, ...options.tags] : options.tags;
    return <main className="max-w-3xl mx-auto py-6 px-4 sm:px-6">
        <AssignmentForm students={students} practices={options.practices} tags={tags} defaultDueOn={assignment.dueOn} minDueOn={sofiaDay(new Date())} initialData={assignment} />
    </main>;
}

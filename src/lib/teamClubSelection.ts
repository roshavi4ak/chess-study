export interface PlanningStudent { id: string; name: string | null; clubIds?: string[] }

export function eligiblePlanningStudents<T extends PlanningStudent>(students: T[], clubIds: string[]) {
    return students.filter(student => student.clubIds?.some(id => clubIds.includes(id)));
}

// Membership overlap never places a child on both sides. The coach can move them manually afterward.
export function teamsByClub(students: PlanningStudent[], clubIds: string[]) {
    return Object.fromEntries(students.flatMap(student => {
        const index = clubIds.findIndex(id => student.clubIds?.includes(id));
        return index < 0 ? [] : [[student.id, index]];
    }));
}

"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { addDays, sofiaDay } from "@/lib/reviewSchedule";
import { isSkillTag } from "@/lib/dailyMission";
import { dateOf, dayOf, goalValues, loadClubStudents } from "@/lib/clubGoalService";
import { managedClubScope, planningClubIds, requirePlanningClubs, requirePlanningCoach, sharedClubScope } from "@/lib/teamClubAccess";
import type { ClubChoice } from "@/lib/clubScope";
import {
    MAX_TEAMS, MIN_TEAMS, OPENING_METRICS, THEME_METRICS, daysLeft, goalPhase, goalProgress, isGoalMetric, isTeamColor, teamStandings, validPeriod,
    type ChallengeScoring, type GoalDefinition, type GoalMetric, type GoalPhase, type TeamStanding,
} from "@/lib/clubGoals";

// Finished challenges and goals stay visible for a while so the club can see who won.
const STUDENT_HISTORY_DAYS = 14;
const COACH_HISTORY_DAYS = 60;
const MAX_BONUS_STEP = 1000;

function revalidate() {
    revalidatePath("/[locale]/coach/teams", "page");
    revalidatePath("/[locale]/challenges", "page");
}

const cleanText = (text: string, max: number) => text.trim().replace(/\s+/g, " ").slice(0, max);

export interface GoalInput {
    clubIds?: string[];
    metric: string;
    tag?: string | null;
    practiceId?: string | null;
    startsOn: string;
    endsOn: string;
}

// Shared checks for challenges and goals; a theme only applies to puzzle measures and an opening only to line measures.
async function checkGoal(input: GoalInput): Promise<Omit<GoalDefinition, "metric"> & { metric: GoalMetric }> {
    if (!isGoalMetric(input.metric)) throw new Error("Unknown measure");
    if (!validPeriod(input.startsOn, input.endsOn)) throw new Error("Invalid dates");
    const tag = THEME_METRICS.includes(input.metric) && input.tag ? cleanText(input.tag, 60) : null;
    const practiceId = OPENING_METRICS.includes(input.metric) && input.practiceId ? input.practiceId : null;
    if (practiceId && !(await prisma.practice.findUnique({ where: { id: practiceId }, select: { id: true } }))) throw new Error("Unknown opening");
    return { metric: input.metric, tag, practiceId, startsOn: input.startsOn, endsOn: input.endsOn };
}

export interface ChallengeInput extends GoalInput {
    name: string;
    scoring: ChallengeScoring;
    teams: { id?: string; name: string; color: string; memberIds: string[] }[];
}

async function checkChallenge(input: ChallengeInput, clubIds: string[]) {
    const goal = await checkGoal(input);
    const name = cleanText(input.name, 80);
    if (!name) throw new Error("Name required");
    if (input.scoring !== "TOTAL" && input.scoring !== "AVERAGE") throw new Error("Invalid scoring");
    if (input.teams.length < MIN_TEAMS || input.teams.length > MAX_TEAMS) throw new Error("Invalid number of teams");
    const students = new Set((await loadClubStudents(clubIds)).map(student => student.id));
    const seen = new Set<string>();
    for (const team of input.teams) {
        if (!cleanText(team.name, 40) || !isTeamColor(team.color)) throw new Error("Invalid team");
        for (const id of team.memberIds) {
            if (!students.has(id) || seen.has(id)) throw new Error("Each child can be in one team only");
            seen.add(id);
        }
    }
    return { name, scoring: input.scoring, metric: goal.metric, tag: goal.tag, practiceId: goal.practiceId, startsOn: dateOf(goal.startsOn), endsOn: dateOf(goal.endsOn) };
}

export async function createChallenge(input: ChallengeInput) {
    const { coachId, clubId, clubIds } = await requirePlanningClubs(input.clubIds);
    const data = await checkChallenge(input, clubIds);
    await prisma.$transaction(async tx => {
        const challenge = await tx.teamChallenge.create({
            data: { ...data, clubId, createdBy: coachId, clubs: { create: clubIds.map(clubId => ({ clubId })) } },
        });
        for (const [order, team] of input.teams.entries()) {
            const created = await tx.challengeTeam.create({ data: { challengeId: challenge.id, name: cleanText(team.name, 40), color: team.color, order } });
            if (team.memberIds.length) {
                await tx.challengeTeamMember.createMany({ data: team.memberIds.map(userId => ({ challengeId: challenge.id, teamId: created.id, userId })) });
            }
        }
    });
    revalidate();
}

export async function updateChallenge(id: string, input: ChallengeInput) {
    const coach = await requirePlanningCoach();
    const original = await prisma.teamChallenge.findFirst({ where: { id, ...managedClubScope(coach.clubIds) }, select: { clubs: { select: { clubId: true } } } });
    if (!original) throw new Error("Unknown challenge");
    const { clubIds, clubId } = await requirePlanningClubs(input.clubIds ?? original.clubs.map(scope => scope.clubId));
    const data = await checkChallenge(input, clubIds);
    await prisma.$transaction(async tx => {
        const existing = await tx.teamChallenge.findFirst({ where: { id, ...managedClubScope(coach.clubIds) }, include: { teams: { select: { id: true } } } });
        if (!existing) throw new Error("Unknown challenge");
        const retained = input.teams.flatMap(team => team.id ? [team.id] : []);
        if (new Set(retained).size !== retained.length || retained.some(teamId => !existing.teams.some(team => team.id === teamId))) throw new Error("Unknown team");
        await tx.teamChallenge.update({ where: { id }, data: { ...data, clubId: existing.clubId && clubIds.includes(existing.clubId) ? existing.clubId : clubId, clubs: { deleteMany: {}, create: clubIds.map(clubId => ({ clubId })) } } });
        // Keep retained team IDs and bonuses. Activity is still calculated from the original student records.
        await tx.challengeTeamMember.deleteMany({ where: { challengeId: id } });
        await tx.challengeTeam.deleteMany({ where: { challengeId: id, id: { notIn: retained } } });
        for (const [order, team] of input.teams.entries()) {
            const teamData = { name: cleanText(team.name, 40), color: team.color, order };
            const saved = team.id
                ? await tx.challengeTeam.update({ where: { id: team.id }, data: teamData })
                : await tx.challengeTeam.create({ data: { ...teamData, challengeId: id } });
            if (team.memberIds.length) await tx.challengeTeamMember.createMany({ data: team.memberIds.map(userId => ({ challengeId: id, teamId: saved.id, userId })) });
        }
    });
    revalidate();
}

export interface ChallengeEdit extends GoalDefinition {
    clubIds: string[];
    id: string;
    name: string;
    scoring: ChallengeScoring;
    teams: { id: string; name: string; color: string; memberIds: string[] }[];
}

export async function getChallengeForEdit(id: string): Promise<ChallengeEdit | null> {
    const { clubIds } = await requirePlanningCoach();
    const challenge = await prisma.teamChallenge.findFirst({ where: { id, ...managedClubScope(clubIds) }, include: { clubs: true, teams: { orderBy: { order: "asc" }, include: { members: true } } } });
    if (!challenge) return null;
    const eligible = new Set((await loadClubStudents(challenge.clubs.map(scope => scope.clubId))).map(student => student.id));
    return {
        id: challenge.id, name: challenge.name, clubIds: challenge.clubs.map(scope => scope.clubId),
        metric: isGoalMetric(challenge.metric) ? challenge.metric : "MANUAL",
        tag: challenge.tag, practiceId: challenge.practiceId,
        startsOn: dayOf(challenge.startsOn), endsOn: dayOf(challenge.endsOn),
        scoring: challenge.scoring === "AVERAGE" ? "AVERAGE" : "TOTAL",
        teams: challenge.teams.map(team => ({ id: team.id, name: team.name, color: team.color, memberIds: team.members.map(member => member.userId).filter(id => eligible.has(id)) })),
    };
}

export interface ClubTeamInput {
    clubIds?: string[];
    name: string;
    color: string;
    memberIds: string[];
}

export interface ClubTeamView extends ClubTeamInput { id: string; clubIds: string[]; clubs: ClubChoice[] }

export async function saveClubTeam(input: ClubTeamInput, id?: string) {
    const coach = await requirePlanningCoach();
    const original = id ? await prisma.clubTeam.findFirst({ where: { id, ...managedClubScope(coach.clubIds) }, select: { clubs: { select: { clubId: true } } } }) : null;
    if (id && !original) throw new Error("Unknown team");
    const { coachId, clubId, clubIds } = await requirePlanningClubs(input.clubIds ?? original?.clubs.map(scope => scope.clubId));
    const name = cleanText(input.name, 40);
    if (!name || !isTeamColor(input.color)) throw new Error("Invalid team");
    const students = new Set((await loadClubStudents(clubIds)).map(student => student.id));
    if (new Set(input.memberIds).size !== input.memberIds.length || input.memberIds.some(member => !students.has(member))) throw new Error("Invalid team members");
    await prisma.$transaction(async tx => {
        const data = { name, color: input.color };
        const existing = id ? await tx.clubTeam.findFirst({ where: { id, ...managedClubScope(coach.clubIds) }, select: { id: true, clubId: true } }) : null;
        if (id && !existing) throw new Error("Unknown team");
        const team = id
            ? await tx.clubTeam.update({ where: { id }, data: { ...data, clubId: existing?.clubId && clubIds.includes(existing.clubId) ? existing.clubId : clubId, clubs: { deleteMany: {}, create: clubIds.map(clubId => ({ clubId })) } } })
            : await tx.clubTeam.create({ data: { ...data, clubId, createdBy: coachId, clubs: { create: clubIds.map(clubId => ({ clubId })) } } });
        await tx.clubTeamMember.deleteMany({ where: { teamId: team.id } });
        if (input.memberIds.length) await tx.clubTeamMember.createMany({ data: input.memberIds.map(userId => ({ teamId: team.id, userId })) });
    });
    revalidate();
}

export async function deleteClubTeam(id: string) {
    const { clubIds } = await requirePlanningCoach();
    await prisma.clubTeam.deleteMany({ where: { id, ...managedClubScope(clubIds) } });
    revalidate();
}

// Moves a child to another team of the same challenge, or out of the challenge when teamId is null.
export async function moveChallengeMember(challengeId: string, userId: string, teamId: string | null) {
    const { clubIds } = await requirePlanningCoach();
    const challenge = await prisma.teamChallenge.findFirst({ where: { id: challengeId, ...managedClubScope(clubIds) }, include: { clubs: true } });
    if (!challenge) throw new Error("Unknown challenge");
    if (!teamId) {
        await prisma.challengeTeamMember.deleteMany({ where: { challengeId, userId } });
    } else {
        const team = await prisma.challengeTeam.findFirst({ where: { id: teamId, challengeId }, select: { id: true } });
        if (!team) throw new Error("Unknown team");
        if (!(await loadClubStudents(challenge.clubs.map(scope => scope.clubId))).some(student => student.id === userId)) throw new Error("Unknown student");
        await prisma.challengeTeamMember.upsert({
            where: { challengeId_userId: { challengeId, userId } },
            create: { challengeId, userId, teamId },
            update: { teamId },
        });
    }
    revalidate();
}

const checkStep = (delta: number) => {
    if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > MAX_BONUS_STEP) throw new Error("Invalid points");
};

export async function addTeamBonus(teamId: string, delta: number) {
    const { clubIds } = await requirePlanningCoach();
    checkStep(delta);
    const { count } = await prisma.challengeTeam.updateMany({ where: { id: teamId, challenge: managedClubScope(clubIds) }, data: { bonus: { increment: delta } } });
    if (!count) throw new Error("Unknown team");
    revalidate();
}

export async function deleteChallenge(id: string) {
    const { clubIds } = await requirePlanningCoach();
    await prisma.teamChallenge.deleteMany({ where: { id, ...managedClubScope(clubIds) } });
    revalidate();
}

export interface ClubGoalInput extends GoalInput {
    title: string;
    target: number;
}

export async function createClubGoal(input: ClubGoalInput) {
    const { coachId, clubId, clubIds } = await requirePlanningClubs(input.clubIds);
    const data = await checkClubGoal(input);
    await prisma.clubGoal.create({ data: { ...data, clubId, createdBy: coachId, clubs: { create: clubIds.map(clubId => ({ clubId })) } } });
    revalidate();
}

async function checkClubGoal(input: ClubGoalInput) {
    const goal = await checkGoal(input);
    const title = cleanText(input.title, 80);
    if (!title) throw new Error("Title required");
    if (!Number.isInteger(input.target) || input.target < 1 || input.target > 1_000_000) throw new Error("Invalid target");
    return { title, target: input.target, metric: goal.metric, tag: goal.tag, practiceId: goal.practiceId, startsOn: dateOf(goal.startsOn), endsOn: dateOf(goal.endsOn) };
}

export async function updateClubGoal(id: string, input: ClubGoalInput) {
    const coach = await requirePlanningCoach();
    const original = await prisma.clubGoal.findFirst({ where: { id, ...managedClubScope(coach.clubIds) }, select: { clubs: { select: { clubId: true } } } });
    if (!original) throw new Error("Unknown goal");
    const { clubId, clubIds } = await requirePlanningClubs(input.clubIds ?? original.clubs.map(scope => scope.clubId));
    const data = await checkClubGoal(input);
    await prisma.$transaction(async tx => {
        const existing = await tx.clubGoal.findFirst({ where: { id, ...managedClubScope(coach.clubIds) }, select: { id: true, clubId: true } });
        if (!existing) throw new Error("Unknown goal");
        await tx.clubGoal.update({ where: { id }, data: { ...data, clubId: existing.clubId && clubIds.includes(existing.clubId) ? existing.clubId : clubId, clubs: { deleteMany: {}, create: clubIds.map(clubId => ({ clubId })) } } });
    });
    revalidate();
}

export interface ClubGoalEdit extends GoalDefinition { id: string; title: string; target: number; clubIds: string[] }

export async function getClubGoalForEdit(id: string): Promise<ClubGoalEdit | null> {
    const { clubIds } = await requirePlanningCoach();
    const goal = await prisma.clubGoal.findFirst({ where: { id, ...managedClubScope(clubIds) }, include: { clubs: true } });
    if (!goal) return null;
    return { id: goal.id, title: goal.title, target: goal.target, clubIds: goal.clubs.map(scope => scope.clubId), metric: isGoalMetric(goal.metric) ? goal.metric : "MANUAL", tag: goal.tag, practiceId: goal.practiceId, startsOn: dayOf(goal.startsOn), endsOn: dayOf(goal.endsOn) };
}

export async function addClubGoalBonus(id: string, delta: number) {
    const { clubIds } = await requirePlanningCoach();
    checkStep(delta);
    const { count } = await prisma.clubGoal.updateMany({ where: { id, ...managedClubScope(clubIds) }, data: { bonus: { increment: delta } } });
    if (!count) throw new Error("Unknown goal");
    revalidate();
}

export async function deleteClubGoal(id: string) {
    const { clubIds } = await requirePlanningCoach();
    await prisma.clubGoal.deleteMany({ where: { id, ...managedClubScope(clubIds) } });
    revalidate();
}

// ----- What the club sees -----

interface PeriodView {
    clubs: ClubChoice[];
    canManage: boolean;
    id: string;
    metric: GoalMetric;
    tag: string | null;
    practiceId: string | null;
    practiceName: string | null;
    startsOn: string;
    endsOn: string;
    phase: GoalPhase;
    daysLeft: number;
}

export interface TeamView extends TeamStanding {
    // Values per child only for coaches; children see their own contribution as myValue.
    members: { id: string; name: string | null; value: number | null }[];
}

export interface ChallengeView extends PeriodView {
    eligibleStudentIds: string[];
    name: string;
    scoring: ChallengeScoring;
    teams: TeamView[];
    myTeamId: string | null;
    myValue: number | null;
}

export interface ClubGoalView extends PeriodView {
    title: string;
    target: number;
    bonus: number;
    total: number;
    percent: number;
    reached: boolean;
    myValue: number | null;
}

export interface ClubChallenges {
    today: string;
    isCoach: boolean;
    challenges: ChallengeView[];
    goals: ClubGoalView[];
}

// Null when the tables do not exist yet (before the database update).
export async function getClubChallenges(allMyClubs = false): Promise<ClubChallenges | null> {
    const session = await auth();
    if (!session?.user?.id) return null;
    const isCoach = session.user.role === "COACH";
    const me = session.user.id;
    const clubId = session.user.clubId;
    const membershipIds = (session.user.clubs ?? []).map(club => club.id);
    const coachClubIds = isCoach && allMyClubs ? planningClubIds(membershipIds, session.user.lichessId) : membershipIds;
    const today = sofiaDay(new Date());
    const since = dateOf(addDays(today, -(isCoach ? COACH_HISTORY_DAYS : STUDENT_HISTORY_DAYS)));
    const visibleClubIds = isCoach && allMyClubs ? coachClubIds : clubId ? [clubId] : [];
    if (!visibleClubIds.length) return { today, isCoach: false, challenges: [], goals: [] };
    try {
        const [challenges, goals] = await Promise.all([
            prisma.teamChallenge.findMany({
                where: { ...sharedClubScope(visibleClubIds), endsOn: { gte: since } },
                orderBy: [{ startsOn: "asc" }, { createdAt: "asc" }],
                include: { clubs: { include: { club: { select: { id: true, name: true } } } }, teams: { orderBy: { order: "asc" }, include: { members: { select: { userId: true } } } } },
            }),
            prisma.clubGoal.findMany({ where: { ...sharedClubScope(visibleClubIds), endsOn: { gte: since } }, include: { clubs: { include: { club: { select: { id: true, name: true } } } } }, orderBy: [{ startsOn: "asc" }, { createdAt: "asc" }] }),
        ]);
        const participatingClubIds = [...new Set([...challenges, ...goals].flatMap(item => item.clubs.map(scope => scope.clubId)))];
        const students = await loadClubStudents(participatingClubIds);
        const practiceIds = [...new Set([...challenges, ...goals].map(item => item.practiceId).filter((id): id is string => !!id))];
        const practiceNames = new Map((await prisma.practice.findMany({ where: { id: { in: practiceIds } }, select: { id: true, name: true } })).map(p => [p.id, p.name]));
        const names = new Map(students.map(student => [student.id, student.name]));

        const period = (item: { id: string; metric: string; tag: string | null; practiceId: string | null; startsOn: Date; endsOn: Date; clubs: { clubId: string; club: ClubChoice }[] }): PeriodView & GoalDefinition => {
            const startsOn = dayOf(item.startsOn);
            const endsOn = dayOf(item.endsOn);
            return {
                id: item.id,
                clubs: item.clubs.map(scope => scope.club),
                canManage: isCoach && item.clubs.length > 0 && item.clubs.every(scope => coachClubIds.includes(scope.clubId)),
                metric: (isGoalMetric(item.metric) ? item.metric : "MANUAL") as GoalMetric,
                tag: item.tag,
                practiceId: item.practiceId,
                practiceName: item.practiceId ? practiceNames.get(item.practiceId) ?? null : null,
                startsOn,
                endsOn,
                phase: goalPhase({ startsOn, endsOn }, today),
                daysLeft: daysLeft(endsOn, today),
            };
        };

        const challengeViews = await Promise.all(challenges.map(async challenge => {
            const base = period(challenge);
            const eligibleStudents = students.filter(student => student.memberships.some(member => challenge.clubs.some(scope => scope.clubId === member.clubId)));
            const eligible = new Set(eligibleStudents.map(student => student.id));
            const memberIds = challenge.teams.flatMap(team => team.members.map(member => member.userId)).filter(id => eligible.has(id));
            const values = base.phase === "upcoming" ? new Map<string, number>() : await goalValues(base, memberIds);
            const scoring = (challenge.scoring === "AVERAGE" ? "AVERAGE" : "TOTAL") as ChallengeScoring;
            const standings = teamStandings(
                challenge.teams.map(team => ({ id: team.id, name: team.name, color: team.color, bonus: team.bonus, memberIds: team.members.map(member => member.userId).filter(id => eligible.has(id)) })),
                values,
                scoring,
            );
            const myTeam = standings.find(team => team.memberIds.includes(me)) ?? null;
            return {
                ...base,
                name: challenge.name,
                eligibleStudentIds: base.canManage ? eligibleStudents.map(student => student.id) : [],
                scoring,
                myTeamId: myTeam?.id ?? null,
                myValue: myTeam ? values.get(me) ?? 0 : null,
                teams: standings.map(team => ({
                    ...team,
                    members: team.memberIds
                        .map(id => ({ id, name: names.get(id) ?? null, value: isCoach && students.find(student => student.id === id)?.memberships.some(member => coachClubIds.includes(member.clubId)) ? values.get(id) ?? 0 : null }))
                        .sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "")),
                })),
            } satisfies ChallengeView;
        }));

        const goalViews = await Promise.all(goals.map(async goal => {
            const base = period(goal);
            const studentIds = students.filter(student => student.memberships.some(member => goal.clubs.some(scope => scope.clubId === member.clubId))).map(student => student.id);
            const values = base.phase === "upcoming" ? new Map<string, number>() : await goalValues(base, studentIds);
            const progress = goalProgress(goal.target, [...values.values()], goal.bonus);
            return {
                ...base,
                title: goal.title,
                target: goal.target,
                bonus: goal.bonus,
                ...progress,
                myValue: values.has(me) ? values.get(me)! : null,
            } satisfies ClubGoalView;
        }));

        return { today, isCoach, challenges: challengeViews, goals: goalViews };
    } catch (error) {
        console.error("[ClubGoals] Could not load challenges and goals:", error);
        return null;
    }
}

// Children, openings and puzzle themes for the coach's forms.
export async function getTeamPlanningOptions() {
    const { clubIds, activeClubId } = await requirePlanningCoach();
    const [students, practices, tags, savedTeams, clubs] = await Promise.all([
        loadClubStudents(clubIds),
        prisma.practice.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
        prisma.$queryRaw<{ tag: string }[]>`
            SELECT t.tag, COUNT(*)::int as count
            FROM "Puzzle", unnest(tags) as t(tag)
            GROUP BY t.tag
            ORDER BY count DESC
        `,
        prisma.clubTeam.findMany({ where: managedClubScope(clubIds), orderBy: { name: "asc" }, include: { clubs: { include: { club: { select: { id: true, name: true } } } }, members: { select: { userId: true } } } }).catch((error: unknown) => {
            // Existing challenges remain manageable while the additive roster migration is pending.
            if (error && typeof error === "object" && "code" in error && error.code === "P2021") return null;
            throw error;
        }),
        prisma.club.findMany({ where: { id: { in: clubIds } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    ]);
    const eligible = new Set(students.map(student => student.id));
    return {
        students: students.map(({ memberships, ...student }) => ({ ...student, clubIds: memberships.map(member => member.clubId) })), clubs, defaultClubId: activeClubId,
        practices, tags: tags.filter(row => isSkillTag(row.tag)).map(row => row.tag), today: sofiaDay(new Date()),
        teamsReady: savedTeams !== null,
        savedTeams: (savedTeams ?? []).map(team => ({ id: team.id, name: team.name, color: team.color, clubIds: team.clubs.map(scope => scope.clubId), clubs: team.clubs.map(scope => scope.club), memberIds: team.members.map(member => member.userId).filter(id => eligible.has(id)) })),
    };
}

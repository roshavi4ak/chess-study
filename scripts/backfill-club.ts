// Assign legacy club-owned records. User memberships stay unchanged by default.
// Run after the club schema is installed:
//   npx tsx scripts/backfill-club.ts "Club name"
// --records-only is an explicit alias for the default. To intentionally include unassigned users,
// pass --include-users instead (not appropriate for the existing mixed-club installation).
//   npx tsx scripts/backfill-club.ts "Club name" --records-only
// Safe to run again: it reuses the club with that name and only touches rows whose clubId is still empty.
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { cleanClubName, newJoinCode } from "../src/lib/clubCodes";

const prisma = new PrismaClient();

async function main() {
    const name = cleanClubName(process.argv[2]);
    if (!name) throw new Error('Usage: npx tsx scripts/backfill-club.ts "Club name"');
    const options = process.argv.slice(3);
    const includeUsers = options.includes("--include-users");
    if (options.some(option => option !== "--records-only" && option !== "--include-users") || (includeUsers && options.includes("--records-only"))) throw new Error("Invalid option");

    const club = await prisma.club.findFirst({ where: { name } }) ?? await prisma.club.create({ data: { name, joinCode: newJoinCode() } });
    const unassigned = { clubId: null };
    const [assignments, teams, challenges, goals, tournaments] = await prisma.$transaction([
        prisma.assignment.updateMany({ where: unassigned, data: { clubId: club.id } }),
        prisma.clubTeam.updateMany({ where: unassigned, data: { clubId: club.id } }),
        prisma.teamChallenge.updateMany({ where: unassigned, data: { clubId: club.id } }),
        prisma.clubGoal.updateMany({ where: unassigned, data: { clubId: club.id } }),
        prisma.clubTournament.updateMany({ where: unassigned, data: { clubId: club.id } }),
    ]);
    const users = includeUsers ? await prisma.$transaction(async database => {
        const unassignedUsers = await database.user.findMany({ where: { clubId: null, memberships: { none: {} } }, select: { id: true } });
        if (!unassignedUsers.length) return 0;
        await database.clubMembership.createMany({ data: unassignedUsers.map(user => ({ userId: user.id, clubId: club.id })), skipDuplicates: true });
        await database.user.updateMany({ where: { id: { in: unassignedUsers.map(user => user.id) } }, data: { clubId: club.id } });
        return unassignedUsers.length;
    }) : 0;
    console.log(`Club "${club.name}" (join code ${club.joinCode}):`, {
        users, assignments: assignments.count, teams: teams.count,
        challenges: challenges.count, goals: goals.count, tournaments: tournaments.count,
    });
}

main()
    .catch(error => { console.error(error); process.exitCode = 1; })
    .finally(() => prisma.$disconnect());

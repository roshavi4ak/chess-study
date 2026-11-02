/* eslint-disable @typescript-eslint/no-require-imports -- Shared competitions and goals against isolated PostgreSQL. */
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {test,before,beforeEach,after}=require('node:test');
const {PrismaClient}=require('@prisma/client');
const {sourceLoader}=require('./test-support/chessnut.cjs');
const url=process.env.SHARED_CLUB_TEST_DATABASE_URL;
if(!url)throw new Error('Set SHARED_CLUB_TEST_DATABASE_URL to an isolated localhost _test database.');
const target=new URL(url);
if(!['localhost','127.0.0.1'].includes(target.hostname)||!target.pathname.endsWith('_test'))throw new Error('Shared club tests require an isolated localhost _test database.');
const prisma=new PrismaClient({datasources:{db:{url}}});
const prefix='shared-club-test-'+randomUUID();
const keys=['A','B','C','coach','coachA','coachB','coachC','a','b','shared','outsider','puzzle'];
const ids=Object.fromEntries(keys.map(key=>[key,prefix+'-'+key]));
const memberships={coach:['A','B'],coachA:['A'],coachB:['B'],coachC:['C'],a:['A'],b:['B'],shared:['A','B'],outsider:['C']};
let viewer;
const load=sourceLoader({
    '@/lib/db':{prisma},'next/cache':{revalidatePath(){}},
    '@/auth':{auth:async()=>{
        if(!viewer)return null;
        const user=await prisma.user.findUniqueOrThrow({where:{id:ids[viewer]},include:{memberships:{include:{club:true}}}});
        return {user:{...user,clubs:user.memberships.map(member=>member.club)}};
    }},
});
const actions=load('src/app/actions/clubGoals.ts');
const clubs=load('src/app/actions/clubs.ts');
const {sofiaDay,addDays}=load('src/lib/reviewSchedule.ts');
const {newJoinCode}=load('src/lib/clubCodes.ts');
const today=sofiaDay(new Date());
const definition={metric:'PUZZLE_POINTS',tag:null,practiceId:null,startsOn:addDays(today,-1),endsOn:addDays(today,7)};
const goalInput={...definition,title:prefix,target:100,clubIds:[ids.A,ids.B]};
const challengeInput={...definition,clubIds:[ids.A,ids.B],name:prefix,scoring:'TOTAL',teams:[{name:'Mixed red',color:'red',memberIds:[ids.a,ids.shared]},{name:'Blue',color:'blue',memberIds:[ids.b]}]};
before(async()=>{
    await prisma.club.createMany({data:['A','B','C'].map(key=>({id:ids[key],name:prefix+'-'+key,joinCode:newJoinCode()}))});
    await prisma.user.createMany({data:Object.keys(memberships).map(key=>({id:ids[key],name:key,role:key.startsWith('coach')?'COACH':'STUDENT',lichessId:ids[key],ratingPuzzle:1200}))});
    await prisma.puzzle.create({data:{id:ids.puzzle,name:prefix,fen:'7k/8/5KQ1/8/8/8/8/8 w - - 0 1',solution:'g6g7',tags:['fork'],createdBy:ids.coach}});
    await prisma.puzzleAttempt.createMany({data:[['a',10],['b',20],['shared',30]].map(([key,points])=>({userId:ids[key],puzzleId:ids.puzzle,success:true,challengePoints:points,createdAt:new Date(`${today}T12:00:00Z`)}))});
});
beforeEach(async()=>{
    viewer='coach';
    await prisma.teamChallenge.deleteMany({where:{createdBy:ids.coach}});await prisma.clubGoal.deleteMany({where:{createdBy:ids.coach}});await prisma.clubTeam.deleteMany({where:{createdBy:ids.coach}});
    await prisma.clubMembership.deleteMany({where:{userId:{in:Object.keys(memberships).map(key=>ids[key])}}});
    for(const [key,scope]of Object.entries(memberships)){
        await prisma.clubMembership.createMany({data:scope.map(club=>({userId:ids[key],clubId:ids[club]}))});
        await prisma.user.update({where:{id:ids[key]},data:{clubId:ids[key==='shared'?'B':scope[0]]}});
    }
});
after(async()=>{
    await prisma.teamChallenge.deleteMany({where:{createdBy:ids.coach}});await prisma.clubGoal.deleteMany({where:{createdBy:ids.coach}});await prisma.clubTeam.deleteMany({where:{createdBy:ids.coach}});
    await prisma.puzzle.deleteMany({where:{id:ids.puzzle}});await prisma.user.deleteMany({where:{id:{in:Object.keys(memberships).map(key=>ids[key])}}});await prisma.club.deleteMany({where:{id:{in:['A','B','C'].map(key=>ids[key])}}});await prisma.$disconnect();
});
const storedChallenge=()=>prisma.teamChallenge.findFirstOrThrow({where:{createdBy:ids.coach},include:{clubs:true,teams:{orderBy:{order:'asc'},include:{members:true}}}});
const storedGoal=()=>prisma.clubGoal.findFirstOrThrow({where:{createdBy:ids.coach},include:{clubs:true}});
test('planning combines the coached clubs and lists a dual member once, without the third club',async()=>{
    const options=await actions.getTeamPlanningOptions();
    assert.deepEqual(options.clubs.map(club=>club.id).sort(),[ids.A,ids.B]);
    assert.deepEqual(options.students.map(student=>student.id).sort(),[ids.a,ids.b,ids.shared].sort());
    assert.deepEqual(options.students.find(student=>student.id===ids.shared).clubIds.sort(),[ids.A,ids.B]);
});
test('shared goal totals use the union, while each single-club goal uses its own members',async()=>{
    await actions.createClubGoal(goalInput);await actions.createClubGoal({...goalInput,title:'Only A',clubIds:[ids.A]});await actions.createClubGoal({...goalInput,title:'Only B',clubIds:[ids.B]});
    const all=await actions.getClubChallenges(true);
    assert.equal(all.goals.find(goal=>goal.title===prefix).total,60);assert.equal(all.goals.find(goal=>goal.title==='Only A').total,40);assert.equal(all.goals.find(goal=>goal.title==='Only B').total,50);
    viewer='a';const a=await actions.getClubChallenges();assert(a.goals.some(goal=>goal.title===prefix));assert(!a.goals.some(goal=>goal.title==='Only B'));
    viewer='b';const b=await actions.getClubChallenges();assert.equal(b.goals.find(goal=>goal.title===prefix).total,60);assert(!b.goals.some(goal=>goal.title==='Only A'));
    viewer='shared';assert.equal((await actions.getClubChallenges()).goals.find(goal=>goal.title===prefix).myValue,30);
    viewer='outsider';assert.equal((await actions.getClubChallenges(true)).goals.length,0);
});
test('mixed challenge standings count a dual member once and are visible from both clubs',async()=>{
    await actions.createChallenge(challengeInput);const stored=await storedChallenge();
    assert.equal(stored.clubs.length,2);assert.equal(stored.teams.flatMap(team=>team.members).length,3);
    const view=(await actions.getClubChallenges()).challenges.find(item=>item.id===stored.id);
    assert.deepEqual(view.teams.map(team=>team.earned),[40,20]);assert(view.canManage);
    viewer='b';const b=(await actions.getClubChallenges()).challenges.find(item=>item.id===stored.id);assert.equal(b.myValue,20);assert(!b.canManage);assert(b.teams.flatMap(team=>team.members).every(member=>member.value===null));
});
test('coaching only one participant grants read-only standings, with foreign individual values hidden',async()=>{
    await actions.createChallenge(challengeInput);await actions.createClubGoal(goalInput);const challenge=await storedChallenge();const goal=await storedGoal();
    viewer='coachA';const view=(await actions.getClubChallenges()).challenges.find(item=>item.id===challenge.id);
    assert(!view.canManage);assert.equal(view.teams.flatMap(team=>team.members).find(member=>member.id===ids.b).value,null);assert.equal(view.teams.flatMap(team=>team.members).find(member=>member.id===ids.a).value,10);
    assert.equal(await actions.getChallengeForEdit(challenge.id),null);assert.equal(await actions.getClubGoalForEdit(goal.id),null);
    await assert.rejects(actions.updateChallenge(challenge.id,challengeInput),/Unknown challenge/);await assert.rejects(actions.updateClubGoal(goal.id,goalInput),/Unknown goal/);
    await assert.rejects(actions.addTeamBonus(challenge.teams[0].id,5),/Unknown team/);await assert.rejects(actions.addClubGoalBonus(goal.id,5),/Unknown goal/);
    await assert.rejects(actions.moveChallengeMember(challenge.id,ids.a,null),/Unknown challenge/);
    await actions.deleteChallenge(challenge.id);await actions.deleteClubGoal(goal.id);
    assert(await prisma.teamChallenge.findUnique({where:{id:challenge.id}}));assert(await prisma.clubGoal.findUnique({where:{id:goal.id}}));
});
test('foreign clubs, foreign children and duplicate challenge members are rejected atomically',async()=>{
    await assert.rejects(actions.createClubGoal({...goalInput,clubIds:[ids.A,ids.C]}),/Unknown club/);await assert.rejects(actions.createClubGoal({...goalInput,clubIds:[]}),/Unknown club/);
    await assert.rejects(actions.createChallenge({...challengeInput,teams:[challengeInput.teams[0],{...challengeInput.teams[1],memberIds:[ids.outsider]}]}));
    await assert.rejects(actions.createChallenge({...challengeInput,teams:[challengeInput.teams[0],{...challengeInput.teams[1],memberIds:[ids.shared]}]}));
    assert.equal(await prisma.teamChallenge.count({where:{createdBy:ids.coach}}),0);assert.equal(await prisma.clubGoal.count({where:{createdBy:ids.coach}}),0);
});
test('shared goal edits preserve all clubs and bonuses when the scope is omitted, and can explicitly narrow it',async()=>{
    await actions.createClubGoal(goalInput);const goal=await storedGoal();await actions.addClubGoalBonus(goal.id,7);
    const {clubIds,...withoutScope}=goalInput;void clubIds;
    await actions.updateClubGoal(goal.id,{...withoutScope,title:'Updated',target:200});let stored=await storedGoal();assert.equal(stored.clubs.length,2);assert.equal(stored.bonus,7);
    await actions.updateClubGoal(goal.id,{...goalInput,clubIds:[ids.B]});stored=await storedGoal();assert.deepEqual(stored.clubs.map(scope=>scope.clubId),[ids.B]);
    assert.equal((await actions.getClubChallenges(true)).goals.find(item=>item.id===goal.id).total,57);
    viewer='a';assert(!(await actions.getClubChallenges()).goals.some(item=>item.id===goal.id));
});
test('editing a shared challenge retains team IDs, bonus points and student activity',async()=>{
    await actions.createChallenge(challengeInput);const original=await storedChallenge();await actions.addTeamBonus(original.teams[0].id,7);
    const snapshot=await prisma.puzzleAttempt.findMany({where:{puzzleId:ids.puzzle},orderBy:{id:'asc'}});const edit=await actions.getChallengeForEdit(original.id);
    const {clubIds,...withoutScope}=edit;void clubIds;
    await actions.updateChallenge(original.id,{...withoutScope,name:'Edited mixed competition',teams:edit.teams.map((team,index)=>({...team,memberIds:index===0?[ids.a]:[ids.b,ids.shared]}))});
    const after=await storedChallenge();assert.equal(after.clubs.length,2);assert.equal(after.teams[0].id,original.teams[0].id);assert.equal(after.teams[0].bonus,7);
    assert.deepEqual(await prisma.puzzleAttempt.findMany({where:{puzzleId:ids.puzzle},orderBy:{id:'asc'}}),snapshot);
    await assert.rejects(actions.moveChallengeMember(original.id,ids.outsider,after.teams[0].id),/Unknown student/);
});
test('shared saved rosters persist independently and require every club for editing or deletion',async()=>{
    const input={clubIds:[ids.A,ids.B],name:prefix,color:'blue',memberIds:[ids.a,ids.b,ids.shared]};await actions.saveClubTeam(input);
    const saved=await prisma.clubTeam.findFirstOrThrow({where:{createdBy:ids.coach},include:{clubs:true}});assert.equal(saved.clubs.length,2);
    assert((await actions.getTeamPlanningOptions()).savedTeams.some(team=>team.id===saved.id));
    viewer='coachA';assert(!(await actions.getTeamPlanningOptions()).savedTeams.some(team=>team.id===saved.id));await assert.rejects(actions.saveClubTeam({...input,clubIds:[ids.A]},saved.id),/Unknown team/);await actions.deleteClubTeam(saved.id);assert(await prisma.clubTeam.findUnique({where:{id:saved.id}}));
});
test('leaving one participating club preserves a shared roster until the last overlap is removed',async()=>{
    await actions.saveClubTeam({clubIds:[ids.A,ids.B],name:prefix,color:'blue',memberIds:[ids.shared]});const team=await prisma.clubTeam.findFirstOrThrow({where:{createdBy:ids.coach}});
    await clubs.removeStudentFromClub(ids.shared);assert.equal(await prisma.clubTeamMember.count({where:{teamId:team.id,userId:ids.shared}}),1);
    await clubs.switchActiveClub(ids.B);await clubs.removeStudentFromClub(ids.shared);assert.equal(await prisma.clubTeamMember.count({where:{teamId:team.id,userId:ids.shared}}),0);assert.equal(await prisma.puzzleAttempt.count({where:{puzzleId:ids.puzzle,userId:ids.shared}}),1);
});
test('single-club challenge member tools cannot draw children from another coached club',async()=>{
    await actions.createChallenge({...challengeInput,clubIds:[ids.A],teams:[{name:'First',color:'red',memberIds:[ids.a]},{name:'Second',color:'blue',memberIds:[ids.shared]}]});const challenge=await storedChallenge();
    await assert.rejects(actions.moveChallengeMember(challenge.id,ids.b,challenge.teams[0].id),/Unknown student/);
    viewer='a';await assert.rejects(actions.createClubGoal(goalInput),/Unauthorized/);await assert.rejects(actions.getTeamPlanningOptions(),/Unauthorized/);
});

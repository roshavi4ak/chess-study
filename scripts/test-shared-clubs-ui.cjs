/* eslint-disable @typescript-eslint/no-require-imports -- Real forms and cards, with persistence/navigation boundaries mocked. */
const assert=require('node:assert/strict');
const {test,beforeEach,afterEach}=require('node:test');
const {JSDOM}=require('jsdom');
const dom=new JSDOM('<html><body></body></html>',{url:'http://localhost/bg/coach/teams'});
for(const key of ['window','self','document','navigator','HTMLElement','Node','Event'])Object.defineProperty(globalThis,key,{configurable:true,value:dom.window[key]});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=require('react');
const {render,screen,fireEvent,cleanup,waitFor,within}=require('@testing-library/react');
const {NextIntlClientProvider}=require('next-intl');
const {sourceLoader}=require('./test-support/chessnut.cjs');
let calls;
const actions=['createChallenge','updateChallenge','createClubGoal','updateClubGoal','saveClubTeam','deleteClubTeam','addTeamBonus','addClubGoalBonus','deleteChallenge','deleteClubGoal','moveChallengeMember'];
const load=sourceLoader({
    '@/app/actions/clubGoals':Object.fromEntries(actions.map(name=>[name,async(...args)=>calls.push([name,...args])])),
    'next/navigation':{useRouter:()=>({refresh(){},push(){}})},
    '@/i18n/navigation':{Link:({href,children,...props})=>React.createElement('a',{href,...props},children)},
});
const ChallengeForm=load('src/components/ChallengeForm.tsx').default;
const GoalForm=load('src/components/ClubGoalForm.tsx').default;
const Library=load('src/components/ClubTeamLibrary.tsx').default;
const {ChallengeCard,ClubGoalCard}=load('src/components/ChallengeBoard.tsx');
const clubs=[{id:'A',name:'BelOzem'},{id:'B',name:'Chirpan'}];
const students=[{id:'a',name:'Anna',ratingPuzzle:1500,clubIds:['A']},{id:'b',name:'Boris',ratingPuzzle:1200,clubIds:['B']},{id:'shared',name:'Shared',ratingPuzzle:1300,clubIds:['A','B']},{id:'foreign',name:'Private outsider',ratingPuzzle:1000,clubIds:['C']}];
const options={clubs,defaultClubId:'A',students,practices:[],tags:[],today:'2026-10-29'};
const messages=Object.fromEntries(['en','bg'].map(locale=>[locale,require(`../messages/${locale}.json`)]));
const show=(node,locale)=>render(React.createElement(NextIntlClientProvider,{locale,messages:messages[locale],timeZone:'Europe/Sofia'},node));
beforeEach(()=>{calls=[]});afterEach(cleanup);
for(const locale of ['en','bg']){
    const t=messages[locale].Teams;
    test(`${locale}: select two clubs, split by club, then manually mix without counting a shared child twice`,async()=>{
        show(React.createElement(ChallengeForm,options),locale);
        assert(!screen.queryByRole('combobox',{name:t.teamFor.replace('{name}','Boris')}));
        fireEvent.click(screen.getByRole('checkbox',{name:'Chirpan'}));
        assert.equal(screen.getAllByRole('combobox',{name:t.teamFor.replace('{name}','Shared')}).length,1);
        assert(!screen.queryByText('Private outsider'));
        fireEvent.click(screen.getByRole('button',{name:t.splitByClub}));
        fireEvent.change(screen.getByRole('combobox',{name:t.teamFor.replace('{name}','Shared')}),{target:{value:'1'}});
        fireEvent.change(screen.getByLabelText(t.challengeName),{target:{value:'Inter-club cup'}});
        fireEvent.click(screen.getByRole('button',{name:t.createChallenge}));
        await waitFor(()=>assert.equal(calls.length,1));
        const input=calls[0][1];assert.deepEqual(input.clubIds,['A','B']);
        assert.deepEqual(input.teams.map(team=>team.name),['BelOzem','Chirpan']);
        assert.deepEqual(input.teams[0].memberIds,['a']);assert.deepEqual([...input.teams[1].memberIds].sort(),['b','shared']);
    });
    test(`${locale}: shared goal saves both clubs and prevents saving without a club`,async()=>{
        show(React.createElement(GoalForm,options),locale);
        fireEvent.click(screen.getByRole('checkbox',{name:'Chirpan'}));
        fireEvent.change(screen.getByLabelText(t.goalTitle),{target:{value:'Together'}});
        fireEvent.click(screen.getByRole('button',{name:t.createGoal}));
        await waitFor(()=>assert.equal(calls.length,1));assert.deepEqual(calls[0][1].clubIds,['A','B']);
        fireEvent.click(screen.getByRole('checkbox',{name:'BelOzem'}));fireEvent.click(screen.getByRole('checkbox',{name:'Chirpan'}));
        assert(screen.getByRole('button',{name:t.createGoal}).disabled);
    });
    test(`${locale}: shrinking club selection removes ineligible children while keeping overlapping members`,async()=>{
        show(React.createElement(ChallengeForm,options),locale);
        fireEvent.click(screen.getByRole('checkbox',{name:'Chirpan'}));fireEvent.click(screen.getByRole('button',{name:t.splitByClub}));
        fireEvent.click(screen.getByRole('checkbox',{name:'Chirpan'}));
        assert(!screen.queryByRole('combobox',{name:t.teamFor.replace('{name}','Boris')}));
        assert(screen.getByRole('combobox',{name:t.teamFor.replace('{name}','Shared')}));
        fireEvent.change(screen.getByLabelText(t.challengeName),{target:{value:'Smaller cup'}});fireEvent.click(screen.getByRole('button',{name:t.createChallenge}));
        await waitFor(()=>assert.equal(calls.length,1));assert(!calls[0][1].teams.flatMap(team=>team.memberIds).includes('b'));
    });
    test(`${locale}: reusable mixed roster submits only eligible children and selected clubs`,async()=>{
        show(React.createElement(Library,{...options,teams:[]}),locale);
        const form=screen.getByRole('button',{name:t.createTeam}).closest('form');
        fireEvent.click(within(form).getByRole('checkbox',{name:'Chirpan'}));
        fireEvent.click(within(form).getByRole('checkbox',{name:/Anna/}));fireEvent.click(within(form).getByRole('checkbox',{name:/Boris/}));
        fireEvent.change(within(form).getByLabelText(t.teamName),{target:{value:'Mixed'}});fireEvent.submit(form);
        await waitFor(()=>assert.equal(calls.length,1));assert.deepEqual(calls[0][1].clubIds,['A','B']);assert.deepEqual(calls[0][1].memberIds,['a','b']);
    });
    test(`${locale}: a coach with read-only shared access sees totals but no management controls`,()=>{
        const period={clubs,canManage:false,metric:'PUZZLES_SOLVED',tag:null,practiceName:null,practiceId:null,startsOn:'2026-10-01',endsOn:'2026-10-31',phase:'active',daysLeft:2};
        show(React.createElement('div',null,
            React.createElement(ChallengeCard,{isCoach:true,challenge:{...period,id:'cup',name:'Shared cup',scoring:'TOTAL',eligibleStudentIds:[],myTeamId:null,myValue:null,teams:[{id:'t',name:'Other club',color:'blue',rank:1,bonus:0,earned:3,score:3,memberIds:['b'],members:[{id:'b',name:'Boris',value:null}]}]}}),
            React.createElement(ClubGoalCard,{isCoach:true,goal:{...period,id:'goal',title:'Together',target:10,total:3,percent:30,reached:false,bonus:0,myValue:null}})),locale);
        assert.equal(screen.queryAllByRole('link',{name:t.edit}).length,0);assert.equal(screen.queryAllByRole('button',{name:t.delete}).length,0);
        assert.equal(screen.queryAllByRole('button',{name:t.addPoints}).length,0);assert.equal(calls.length,0);
    });
}

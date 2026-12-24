const {test,afterEach} = require('node:test');
const assert = require('node:assert/strict');
const r=require('../dist/tests/src/api/registration');
const original=global.fetch;
global.__DEV__=false;
process.env.EXPO_PUBLIC_API_URL='https://league.example/api';
afterEach(()=>{global.fetch=original;});
const person={firstName:'Jo',lastName:'Chen',playerId:'p',lastSeason:'Winter',lastTeam:'Sharks',lastJersey:0};

test('returning search uses prior season, team, and jersey zero without merging namesakes',()=>{
	const people=[person,{...person,playerId:'other',lastTeam:'Wolves'}];
	assert.deepEqual(r.searchPlayers(people,'  CHEN winter shark 0 '),[person]);
	assert.deepEqual(r.namesakes(people,' jo ','Chen '),people);
	assert.deepEqual(r.namesakes(people,'Jordan','Chen'),[]);
});
test('placement reads, transfer and removal stay scoped to the selected season and team',async()=>{
	const scope={leagueId:'l',seasonId:'s',teamId:'t'};
	const root='https://league.example/api/leagues/l/seasons/s/teams/t';
	const body={requestId:'id',playerId:'p',fromEntryId:'old',jerseyNumber:0};
	const calls=[];
	global.fetch=async(url,req)=>{
		calls.push([url,req.method||'GET',req.body]);
		return req.method==='DELETE'?new Response(null,{status:204}):Response.json([]);
	};
	await r.roster(scope);await r.candidates(scope);await r.register(scope,body);await r.removeEntry(scope,'old');
	assert.deepEqual(calls,[[root+'/roster','GET',undefined],[root+'/candidates','GET',undefined],
		[root+'/roster','POST',JSON.stringify(body)],[root+'/roster/old','DELETE',undefined]]);
});

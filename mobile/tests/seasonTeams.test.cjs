const {test} = require('node:test');
const assert = require('node:assert/strict');
const {participatingTeams,entryChanges,saveEntries,createSeason} = require('../dist/tests/src/api/seasons');
const teams = ['a','b','c'].map(id => ({id,name:id}));
const season = {id:'winter',active:true,teamIds:['a','b']};
test('season filters support empty entry lists and older servers',()=>{
	assert.deepEqual(participatingTeams(teams,season),teams.slice(0,2));
	assert.deepEqual(participatingTeams(teams,{teamIds:[]}),[]);
	assert.deepEqual(participatingTeams(teams,{}),teams);
	assert.deepEqual(participatingTeams(teams),[]);
});
test('review lists only changed teams without mutating history',()=>{
	assert.deepEqual(entryChanges(teams,season.teamIds,['c','a']),{added:[teams[2]],removed:[teams[1]]});
	assert.deepEqual(season.teamIds,['a','b']);
	assert.throws(()=>saveEntries('l',{...season,active:false},[]));
});
test('new seasons start empty and selection checks the previous entries',async t=>{
	global.__DEV__=false;
	process.env.EXPO_PUBLIC_API_URL='https://league.example/api';
	const calls=[];
	t.mock.method(global,'fetch',async(url,options)=>{
		calls.push([url,options.method,JSON.parse(options.body)]);
		return Response.json(season);
	});
	await createSeason('l','Winter',true);
	await saveEntries('l',season,['b']);
	assert.deepEqual(calls,[
		['https://league.example/api/leagues/l/seasons','POST',{name:'Winter',activate:true,startEmpty:true}],
		['https://league.example/api/leagues/l/seasons/winter/teams','PUT',{expectedTeamIds:['a','b'],teamIds:['b']}],
	]);
});

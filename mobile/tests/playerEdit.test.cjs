const test=require('node:test');
const assert=require('node:assert/strict');
const {positions}=require('../dist/tests/src/screens/teams/playerDraft');
const {editPlayer}=require('../dist/tests/src/api/registration');
const {saveRules}=require('../dist/tests/src/api/checks');
test('positions retain older labels and support clearing',()=>{
	assert.ok(positions('Basketball','Wing').includes('Wing'));
	assert.ok(positions('Basketball','').includes('Point guard'));
	assert.ok(positions('Soccer','').includes('Goalkeeper'));
	assert.equal(positions('Basketball','Center').filter(x=>x==='Center').length,1);
	assert.ok(positions('Basketball','').includes(''));
});
test('player edits include the original placement and season rules do not require a team',async t=>{
	global.__DEV__=false;
	process.env.EXPO_PUBLIC_API_URL='https://example.com/api';
	const calls=[];
	t.mock.method(global,'fetch',async(url,o)=>{calls.push([url,o.method,JSON.parse(o.body)]);return Response.json({})});
	const scope={leagueId:'l',seasonId:'s'};
	const original={entryId:'e',jerseyNumber:8};
	await editPlayer({...scope,teamId:'t'},original,{jerseyNumber:0});
	await saveRules(scope,{revision:2},1500,'USD','');
	assert.deepEqual(calls[0],['https://example.com/api/leagues/l/seasons/s/teams/t/roster/e','PUT',{expected:original,jerseyNumber:0}]);
	assert.equal(calls[1][0],'https://example.com/api/leagues/l/seasons/s/registration-rules');
});

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {groupOptions,groupRows,groupGamesFor,saveGroups}=require('../dist/tests/src/api/groups');
const assignments=[{teamId:'a',division:'East',conference:'East'},{teamId:'b',division:'East',tier:'Gold'}];
test('single table stays unchanged with no groups for six or eight entrants',()=>{
	for(const length of [6,8]){
		const rows=Array.from({length},(_,i)=>({teamId:String(i),rank:i+1}));
		assert.deepEqual(groupOptions(rows),[]);
		assert.equal(groupRows(rows),rows);
	}
});
test('identical labels in independent categories stay separate and crossover counts once',()=>{
	const groups=groupOptions(assignments);
	assert.equal(groups.length,3);
	const east=groups.find(g=>g.name==='Division · East');
	const games=['ab','ca','bd','cd'].map(([homeTeamId,awayTeamId])=>({homeTeamId,awayTeamId}));
	assert.deepEqual(groupGamesFor(games,east),games.slice(0,3));
});
test('overall records retain ties and leave unplayed teams unranked in filtered standings',()=>{
	const rows=[1,2,2,4,5,null].map((rank,i)=>({teamId:String(i),rank,wins:6-i}));
	const result=groupRows(rows,{members:new Set(['1','2','4','5'])});
	assert.deepEqual(result.map(r=>r.rank),[1,1,3,null]);
	assert.deepEqual(result.map(r=>r.wins),[5,4,2,1]);
	assert.equal(rows[1].rank,2);
});
test('group changes carry the original team assignments',async t=>{
	global.__DEV__=false;
	process.env.EXPO_PUBLIC_API_URL='https://example.com/api';
	t.mock.method(global,'fetch',async(url,o)=>{
		assert.equal(url,'https://example.com/api/leagues/l/seasons/s/groups');
		assert.deepEqual(JSON.parse(o.body),{expected:assignments,groups:[]});
		return Response.json({});
	});
	await saveGroups('l',{id:'s',groups:assignments},[]);
});

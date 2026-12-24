const test=require('node:test');
const assert=require('node:assert/strict');
const {signupKey,signupLink,available,deadline,settings,apply,decide}=require('../dist/tests/src/api/intake');
global.__DEV__=false;
process.env.EXPO_PUBLIC_API_URL='https://league.example/api';
const key='12345678-abcd-1234-abcd-123456789012';
test('intake accepts only signup links for this server or the app route',()=>{
	assert.equal(signupKey(signupLink(key)),key);
	assert.equal(signupKey('leaguemanager://signup/'+key),key);
	for(const text of [key,signupLink(key)+'?',signupLink(key).replace('signup','watch'),signupLink(key).replace('league','foreign')])
		assert.equal(signupKey(text),'');
});
test('available seats exclude earlier requests and validate limits',()=>{
	const c={id:'a',name:'A',capacity:5,rostered:3,waiting:2};
	assert.equal(available(c),0);
	assert.equal(available({...c,capacity:null}),null);
	const board={teams:[c],revision:1};
	for(const v of ['2','-1','3.2','0','3e1'])assert.throws(()=>settings(board,true,null,{a:v}));
	assert.deepEqual(settings(board,true,null,{a:''}).limits,[{team:'a',capacity:null}]);
});
test('deadline is inclusive of the local day and rejects rollover',()=>{
	assert.equal(deadline(''),null);
	assert.throws(()=>deadline('2027-02-29'));
	assert.equal(new Date(deadline('2028-02-29')).getHours(),23);
});
test('identity and priority cannot be supplied by the mobile application',async t=>{
	const calls=[];
	t.mock.method(global,'fetch',async(url,o)=>{calls.push([url,JSON.parse(o.body)]);return Response.json([])});
	await apply(key,'t',' Guard ',2,true);
	await decide('l','s',{id:'a',revision:3},true,'p');
	assert.deepEqual(calls[0],['https://league.example/api/registration/mine',{key,team:'t',position:'Guard',ruleRevision:2,accepted:true}]);
	assert.deepEqual(calls[1],['https://league.example/api/leagues/l/seasons/s/intake/a',{expected:3,approve:true,playerId:'p',confirmNew:false}]);
});

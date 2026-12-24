const {test}=require('node:test');
const assert=require('node:assert/strict');
const {cents,money}=require('../dist/tests/src/api/fees');
test('manual amounts preserve cents and support decimal commas',()=>{
	assert.equal(cents('0'),0);
	assert.equal(cents(' 10.01 '),1001);
	assert.equal(cents('1,3'),130);
	assert.equal(cents('999999.99'),99999999);
	assert.equal(money(109,'CAD'),'CAD 1.09');
});
test('invalid amounts are never rounded, interpreted as zero or truncated',()=>{
	for(const value of ['',' ','-1','1.','0.009','2.2.2','1e3','1,000','1000000','NaN','Infinity']) {
		assert.equal(cents(value),undefined);
	}
});

const checks=require('../dist/tests/src/api/checks');
test('signature dates require a real calendar date',()=>{
	assert.equal(checks.signedDate('2024-02-29'),true);
	for(const date of ['2025-02-29','2024-04-31','2023-2-1','2999-12-31','']) assert.equal(checks.signedDate(date),false);
});
test('waiver indicators are independent from manual eligibility',()=>{
	const row={status:'ELIGIBLE',details:{accepted:false}};
	assert.equal(checks.waiverStatus({wording:'A'},row),'Missing');
	assert.equal(checks.waiverStatus({wording:''},row),'Not required');
	assert.equal(checks.decisions[row.status],'Eligible');
});
test('checks and edits use the scoped team, rule revision and exact entry',async t=>{
	global.__DEV__=false;
	process.env.EXPO_PUBLIC_API_URL='https://league.example/api';
	const api='https://league.example/api/leagues/l/seasons/s/teams/t/checks';
	const calls=[];
	t.mock.method(global,'fetch',async (url,req)=>{
		calls.push([url,req.method||'GET',req.body&&JSON.parse(req.body)]);
		return Response.json({active:true,players:[]});
	});
	const scope={leagueId:'l',seasonId:'s',teamId:'t'};
	await checks.getChecks(scope);
	await checks.saveRules(scope,{revision:3},1999,'USD','  Version one ');
	const payment={expected:2,ruleRevision:4,amount:600,kind:'PAYMENT',requestId:'abc',detail:''};
	await checks.recordCheck(scope,'entry',payment);
	assert.deepEqual(calls,[[api,'GET',undefined],[api+'/rules','PUT',{expected:3,fee:1999,currency:'USD',wording:'Version one'}],
		[api+'/entry','POST',payment]]);
});

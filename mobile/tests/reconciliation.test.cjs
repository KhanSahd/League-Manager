const { test } = require('node:test');
const assert = require('node:assert/strict');
const { csv, balanceStatus, difference, reconciliation, unchanged } = require('../dist/tests/src/api/reconciliation');
const payment = {id:'m1',recordedAt:'2026-01-01T10:00:00Z',kind:'PAYMENT',amount:6000,reference:'  =BAD()',teamAtEntry:'Waves'};
const refund = {...payment,id:'m2',recordedAt:'2026-01-02T10:00:00Z',kind:'REFUND',amount:501,reference:'ref, "two"'};
const player = {playerId:'p1',name:'Jo, "JJ" Chen',team:'Sharks',net:5499,payments:6000,refunds:501,waived:false,
	due:4501,credit:0,movements:[refund,payment],privateNote:'Hidden'};
const report = {league:'Harbour',season:'Winter',currency:'USD',fee:10000,generatedAt:'2026-01-03T00:00:00Z',players:[player]};

test('balance CSV preserves cents, quotes names and omits ledger and private details',()=>{
	const text=csv(report,'balances');
	assert.ok(text.startsWith('\uFEFFLeague,'));
	assert.match(text,/"Jo, ""JJ"" Chen","Sharks","Partial",100.00,0.00,60.00,5.01,54.99,45.01,0.00/);
	assert.doesNotMatch(text,/BAD|Hidden/);
	assert.match(csv({...report,players:[{...player,team:null,due:0}]},'balances'),/"Off roster",0.00,0.00/);
	assert.match(csv({...report,players:[{...player,waived:true,due:0}]},'balances'),/"Waived",100.00,45.01/);
});
test('transaction CSV sorts events, signs refunds and excludes waiver reasons',()=>{
	const text=csv({...report,players:[{...player,movements:[refund,payment,{...refund,kind:'WAIVE',reference:'Private'}]}]},'transactions');
	assert.ok(text.indexOf('m1')<text.indexOf('m2'));
	assert.match(text,/"PAYMENT",60.00,"'=BAD\(\)"/);
	assert.match(text,/"REFUND",-5.01,"ref, ""two"""/);
	assert.match(text,/"WAIVE",0.00,""/);
	assert.doesNotMatch(text,/Hidden|Private|Sharks/);
});
test('untrusted CSV cells cannot introduce new lines or spreadsheet formulas',()=>{
	for (const prefix of ['=','+','-','@','＝','＠']) {
		const text=csv({...report,league:'\t '+prefix+'A\nB'},'balances');
		assert.ok(text.split('\r\n')[1].startsWith('"'+"'"+prefix+'A B"'));
		assert.equal(text.split('\n').length,3);
	}
});
test('reconciliation compares exact cents including zero, shortfalls and season totals above a single fee',()=>{
	assert.equal(difference('0',0),0);
	assert.equal(difference('54,99',5499),0);
	assert.equal(difference('54.98',5499),-1);
	assert.equal(difference('1000000',99999999),1);
	for(const v of ['','-1','1.002','1e3','999999999999999999'])assert.equal(difference(v,0),undefined);
	assert.equal(balanceStatus({...player,credit:30,due:0}),'Overpaid');
});
test('fresh export checks ignore only generation time and keep the league and season scope',async t=>{
	global.__DEV__=false;
	process.env.EXPO_PUBLIC_API_URL='https://league.example/api';
	t.mock.method(global,'fetch',async url=>{
		assert.equal(url,'https://league.example/api/leagues/l/seasons/s/reconciliation');
		return Response.json({...report,generatedAt:'later'});
	});
	assert.ok(unchanged(report,await reconciliation('l','s')));
	assert.ok(!unchanged(report,{...report,players:[]}));
});

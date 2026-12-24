const {test,afterEach} = require('node:test');
const assert = require('node:assert/strict');
const push = require('../dist/tests/src/api/push');
const {setSession} = require('../dist/tests/src/api/client');
global.__DEV__ = false;
process.env.EXPO_PUBLIC_API_URL = 'https://league.example/api';
const original = global.fetch;
const id = '23b30174-53e1-4471-a423-000000000001';
afterEach(() => { global.fetch = original; setSession(); });

test('push taps accept only opaque delivery ids, never arbitrary routes', async () => {
	for (const value of [null, 'https://example.com', '../me', 123, {}, undefined]) {
		assert.equal(push.deliveryId({deliveryId:value}),undefined);
	}
	assert.throws(()=>push.resolvePush('../me'));
	assert.equal(push.deliveryId({deliveryId:id, leagueId:'other'}),id);
	setSession({token:'fixture',onExpired() {}});
	global.fetch = async (url, req) => {
		assert.equal(req.headers.get('Authorization'),'Bearer fixture');
		assert.equal(url,'https://league.example/api/push/deliveries/'+id);
		return Response.json({gameId:'verified'});
	};
	assert.equal((await push.resolvePush(id)).gameId,'verified');
});

test('registration keeps tokens out of URLs and limits preferences to one league', async () => {
	const requests = [];
	global.fetch = async (url, req) => {
		requests.push([url.replace('https://league.example/api',''),req.method,JSON.parse(req.body||'{}')]);
		return req.method==='PUT' ? Response.json({available:true,subscribed:true}) : new Response(null,{status:204});
	};
	await push.subscribe(id,'league','fictional','team');
	await push.subscribe(id,'league','fictional');
	await push.refreshToken(id,'rotated');
	await push.unsubscribe(id,'league');
	push.rememberDevice(id);
	push.detachDevice();
	push.detachDevice();
	const device = '/push/devices/'+id;
	const league = device+'/leagues/league';
	assert.deepEqual(requests,[
		[league,'PUT',{token:'fictional',teamId:'team'}],
		[league,'PUT',{token:'fictional'}],
		[device,'PATCH',{token:'rotated'}],
		[league,'DELETE',{}],
		[device,'DELETE',{}],
	]);
});

const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { scheduleGame, upcomingGames, validateFixture, submissionKey } = require('../dist/tests/src/api/games');
const { setSession } = require('../dist/tests/src/api/client');

const season = { id: 'winter', startsOn: '2028-01-02', endsOn: '2028-01-02' };
const teams = [{ id: 'north' }, { id: 'south' }];
const draft = {
	homeTeamId: 'north', awayTeamId: 'south', venue: 'East Gym',
	timeZone: 'America/Toronto', startsAt: '2028-01-03T00:30:00.000Z',
};
const original = global.fetch;
beforeEach(() => {
	global.__DEV__ = false;
	process.env.EXPO_PUBLIC_API_URL = 'https://league.example/api';
	setSession({ token: 'fixture', onExpired: () => {} });
});
afterEach(() => { global.fetch = original; setSession(); });

test('season bounds follow the venue calendar across UTC midnight', () => {
	assert.equal(validateFixture(draft, teams, season), undefined);
	for (const startsAt of ['2028-01-02T04:59:59Z', '2028-01-03T05:00:00Z']) {
		assert.match(validateFixture({ ...draft, startsAt }, teams, season), /season/);
	}
});

test('a fixture needs a season, a venue and two eligible opponents', () => {
	assert.ok(validateFixture(draft, teams));
	assert.ok(validateFixture(draft, teams.slice(1), season));
	assert.ok(validateFixture({ ...draft, homeTeamId: 'south' }, teams, season));
	assert.ok(validateFixture({ ...draft, venue: '   ' }, teams, season));
});

test('lost response retries use one submission ID and preserve the API contract', async () => {
	let n = 0;
	const key = submissionKey(() => 'request-' + ++n);
	const calls = [];
	global.fetch = async (url, options) => {
		assert.equal(url, 'https://league.example/api/leagues/a/seasons/winter/games');
		assert.equal(options.method, 'POST');
		assert.equal(options.headers.get('Authorization'), 'Bearer fixture');
		calls.push(JSON.parse(options.body));
		if (calls.length === 1) throw new Error('offline');
		return Response.json({ id: 'game' });
	};
	const send = () => scheduleGame('a', 'winter', draft, key('a', 'winter', draft));
	await assert.rejects(send(), /offline/);
	assert.deepEqual(await send(), { id: 'game' });
	assert.deepEqual(calls[0], { ...draft, requestId: 'request-1' });
	assert.deepEqual(calls[0], calls[1]);
	assert.equal(key('a', 'winter', { ...draft, venue: ' East Gym ' }), 'request-1');
	assert.equal(key('a', 'winter', { ...draft, venue: 'West Gym' }), 'request-2');
	assert.equal(key('a', 'spring', draft), 'request-3');
});

test('schedule errors retain status and message for commissioners', async () => {
	global.fetch = async () => Response.json({ message: 'Request conflict' }, { status: 409 });
	await assert.rejects(scheduleGame('a', 'winter', draft, 'request'), { status: 409, message: 'Request conflict' });
});

test('Home requests upcoming games in the specified league and season', async () => {
	global.fetch = async (url, options) => {
		assert.equal(url, 'https://league.example/api/leagues/b/seasons/winter/games?from=2028-01-03T00%3A30%3A00.000Z');
		assert.equal(options.headers.get('Authorization'), 'Bearer fixture');
		return Response.json([]);
	};
	assert.deepEqual(await upcomingGames('b', 'winter', new Date(draft.startsAt)), []);
});

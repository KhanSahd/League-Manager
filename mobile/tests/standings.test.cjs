const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { standings, updateRule, percentage } = require('../dist/tests/src/api/standings');
const original = global.fetch;
global.__DEV__ = false;
process.env.EXPO_PUBLIC_API_URL = 'https://league.example/api';
afterEach(() => { global.fetch = original; });

test('standings distinguish zero wins from unplayed teams', () => {
	assert.deepEqual([null, 0, 1/3, 0.5, 1].map(percentage), ['—', '.000', '.333', '.500', '1.000']);
});
test('standings and rule changes stay in the chosen season and handle conflicts', async () => {
	const path = 'https://league.example/api/leagues/league/seasons/winter/standings';
	global.fetch = async url => {
		assert.equal(url, path);
		return Response.json({ tiebreak: 'DIFFERENTIAL', teams: [] });
	};
	const table = await standings('league', 'winter');
	global.fetch = async (url, req) => {
		assert.equal(url, path + '/rules');
		assert.equal(req.method, 'PUT');
		assert.deepEqual(JSON.parse(req.body), { expected: 'DIFFERENTIAL', tiebreak: 'SHARED' });
		return Response.json({ message: 'Rules changed' }, { status: 409 });
	};
	await assert.rejects(updateRule('league', 'winter', table.tiebreak, 'SHARED'), { status: 409 });
});

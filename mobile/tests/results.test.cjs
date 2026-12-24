const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { validateScore, postResult, groupGames } = require('../dist/tests/src/api/games');
const original = global.fetch;
global.__DEV__ = false;
process.env.EXPO_PUBLIC_API_URL = 'https://league.example/api';
const game = { leagueId: 'l', seasonId: 's', id: 'a', revision: 3, status: 'SCHEDULED', startsAt: '2025-01-01T00:00:00Z' };
const final = { ...game, status: 'FINAL', homeScore: 0, awayScore: 8, revision: 4 };
afterEach(() => { global.fetch = original; });

test('score validation accepts zero but rejects ties, partial scores, decimals and blank reasons', () => {
	assert.equal(validateScore(game, '0', '8', ''), undefined);
	for (const value of ['', ' ', '8', '1.5', '-1', '1e3', '2147483648']) assert.ok(validateScore(game, value, '8', ''));
	assert.ok(validateScore(final, '2', '8', '  '));
	assert.ok(validateScore(final, '0', '8', 'Review'));
});

test('result writes use the current revision and send a reason only for corrections', async () => {
	const sent = [];
	global.fetch = async (url, req) => {
		assert.equal(url, 'https://league.example/api/leagues/l/seasons/s/games/a/result');
		assert.equal(req.method, 'PUT');
		sent.push(JSON.parse(req.body));
		return Response.json(final);
	};
	await postResult(game, '0', '8', '');
	await postResult(final, '10', '8', ' Review ');
	assert.deepEqual(sent, [{ revision: 3, homeScore: 0, awayScore: 8 },
		{ revision: 4, homeScore: 10, awayScore: 8, reason: 'Review' }]);
});

test('final games are newest first and never awaiting a score or next up', () => {
	const newer = { ...final, startsAt: '2026-01-02T00:00:00Z' };
	const groups = groupGames([game, final, newer], Date.parse('2026-01-01'));
	assert.deepEqual(groups.finals, [newer, final]);
	assert.deepEqual(groups.past, [game]);
	assert.deepEqual(groups.upcoming, []);
});

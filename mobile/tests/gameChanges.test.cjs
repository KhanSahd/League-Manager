const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { groupGames, editGame, cancelGame, seasonGames, gameHistory } = require('../dist/tests/src/api/games');
const { setSession } = require('../dist/tests/src/api/client');
const original = global.fetch;
global.__DEV__ = false;
process.env.EXPO_PUBLIC_API_URL = 'https://league.example/api';
const base = 'https://league.example/api/leagues/l/seasons/s/games';
const fixture = { homeTeamId: 'a', awayTeamId: 'b', startsAt: '2029-03-01T22:30:00Z', timeZone: 'UTC', venue: 'Court 4' };
const game = { ...fixture, id: 'game', leagueId: 'l', seasonId: 's', revision: 2, status: 'SCHEDULED' };
afterEach(() => { global.fetch = original; setSession(); });

test('rescheduling and cancellation submit only editable fields and current revision', async () => {
	setSession({ token: 'example', onExpired: () => {} });
	const received = [];
	global.fetch = async (url, options) => {
		assert.equal(options.headers.get('Authorization'), 'Bearer example');
		received.push([url, options.method, JSON.parse(options.body)]);
		return Response.json({ ...game, revision: 3 });
	};
	const edited = await editGame(game, { ...game, venue: ' New gym ' });
	await cancelGame(edited, ' Snow ');
	assert.deepEqual(received, [
		[base + '/game', 'PUT', { ...fixture, venue: 'New gym', revision: 2 }],
		[base + '/game/cancel', 'POST', { reason: 'Snow', revision: 3 }],
	]);
});

test('cancelled games never become next and past games display newest first', () => {
	const cancelled = { ...game, status: 'CANCELLED' };
	const a = { ...game, startsAt: '2025-01-01T00:00:00Z' };
	const b = { ...game, startsAt: '2026-01-01T00:00:00Z' };
	const now = Date.parse(game.startsAt);
	assert.deepEqual(groupGames([a, b, cancelled, game], now), { upcoming: [game], finals: [], cancelled: [cancelled], past: [b, a] });
	assert.deepEqual(groupGames([cancelled], now).upcoming, []);
});

test('history and full schedule use the selected league and season', async () => {
	const paths = [];
	global.fetch = async url => { paths.push(url); return Response.json([]); };
	await seasonGames('l', 's');
	await gameHistory(game);
	assert.deepEqual(paths, [base, base + '/game/history']);
});

test('conflicts are surfaced without automatically replaying a stale change', async () => {
	let calls = 0;
	global.fetch = async () => { calls++; return Response.json({ message: 'Game changed' }, { status: 409 }); };
	await assert.rejects(editGame(game, fixture), { status: 409 });
	await assert.rejects(cancelGame(game, 'No court'), { status: 409 });
	assert.equal(calls, 2);
});

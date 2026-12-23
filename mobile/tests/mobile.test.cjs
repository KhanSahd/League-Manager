const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

// Replace only the native storage boundary. Exercise the real API and Redux modules.
let saved;
require.cache[require.resolve('expo-secure-store')] = {
	loaded: true,
	exports: {
		getItemAsync: async () => saved,
		setItemAsync: async (_, value) => { saved = value; },
		deleteItemAsync: async () => { saved = null; },
	},
};
const { api, setSession } = require('../dist/tests/src/api/client');
const { deleteTeam, removePlayer } = require('../dist/tests/src/api/teams');
const originalFetch = global.fetch;
beforeEach(() => {
	saved = 'test-session';
	setSession({ token: saved, onExpired: () => {} });
	global.__DEV__ = false;
	process.env.EXPO_PUBLIC_API_URL = 'https://league.example/api/';
	global.fetch = async () => { throw new Error('Unexpected fetch'); };
});
afterEach(() => { global.fetch = originalFetch; });

test('release blocks HTTP and missing configuration before fetch', async () => {
	process.env.EXPO_PUBLIC_API_URL = 'http://localhost/api';
	await assert.rejects(api('/me'), /HTTPS/);
	delete process.env.EXPO_PUBLIC_API_URL;
	process.env.EXPO_PUBLIC_IP_ADDY = 'localhost';
	await assert.rejects(api('/me'), /HTTPS/);
	global.__DEV__ = true;
	global.fetch = async url => Response.json({ url });
	assert.equal((await api('/me')).url, 'http://localhost:8080/api/me');
});

test('login never logs the body or attaches a saved bearer', async t => {
	const log = t.mock.method(console, 'log', () => {});
	global.fetch = async (url, { headers }) => {
		assert.equal(url, 'https://league.example/api/auth/login');
		assert.equal(headers.has('Authorization'), false);
		return Response.json({ token: 'test' });
	};
	await api('/auth/login', { method: 'POST', body: '{"password":"fixture"}' });
	assert.equal(log.mock.callCount(), 0);
});

test('both empty delete contracts succeed with authentication', async () => {
	global.fetch = async (_, { headers }) => {
		assert.equal(headers.get('Authorization'), 'Bearer test-session');
		return new Response(null, { status: 204 });
	};
	assert.equal(await deleteTeam('team'), undefined);
	global.fetch = async () => new Response('');
	assert.equal(await removePlayer('team', 'player'), undefined);
});

test('preserves status on JSON, text and empty failures, rejects broken JSON success', async () => {
	for (const [response, message] of [
		[Response.json({ message: 'Conflict' }, { status: 409 }), 'Conflict'],
		[new Response('Denied', { status: 403 }), 'Denied'],
		[new Response(null, { status: 401 }), 'Request failed (HTTP 401)'],
		[new Response('invalid'), 'Unexpected response from the server.'],
	]) {
		global.fetch = async () => response;
		await assert.rejects(api('/me'), { status: response.status, message });
	}
});

const { store } = require('../dist/tests/src/redux/store');
const { bootstrapAuth, completeLogin, logout } = require('../dist/tests/src/redux/slices/AuthSlice');
const { fetchMyLeagues } = require('../dist/tests/src/redux/slices/leaguesSlice');
const { fetchTeamsForLeague, removeTeamFromLeague } = require('../dist/tests/src/redux/slices/TeamsSlice');
const { fetchPlayersForTeam, removePlayerFromTeam } = require('../dist/tests/src/redux/slices/PlayersSlice');

test('offline startup preserves the token, retry restores user and 403 retains access', async () => {
	global.fetch = async () => { throw new TypeError('offline'); };
	await store.dispatch(bootstrapAuth());
	assert.equal(saved, 'test-session');
	assert.ok(store.getState().auth.error);
	global.fetch = async (_, { headers }) => {
		assert.equal(headers.get('Authorization'), 'Bearer test-session');
		return Response.json({ id: 'A' });
	};
	await store.dispatch(bootstrapAuth());
	assert.equal(store.getState().auth.user.id, 'A');
	assert.equal('token' in store.getState().auth, false);
	global.fetch = async () => new Response(null, { status: 403 });
	await assert.rejects(api('/teams'), { status: 403 });
	assert.equal(store.getState().auth.user.id, 'A');
	global.fetch = async () => new Response(null, { status: 401 });
	await assert.rejects(api('/teams'), { status: 401 });
	assert.equal(store.getState().auth.user, null);
	assert.equal(saved, null);
});

test('invalid startup credentials are removed and failed login cannot persist', async () => {
	global.fetch = async () => new Response(null, { status: 401 });
	await store.dispatch(bootstrapAuth());
	assert.equal(saved, null);
	assert.equal(store.getState().auth.error, null);
	await assert.rejects(store.dispatch(completeLogin('bad')), { status: 401 });
	assert.equal(saved, null);
});

test('account change clears loaded data and ignores late responses including stale 401', async () => {
	global.fetch = async () => Response.json({ id: 'A' });
	await store.dispatch(completeLogin('A'));
	global.fetch = async () => Response.json([{ id: 'private' }]);
	await store.dispatch(fetchMyLeagues());
	assert.equal(store.getState().leagues.leagues.length, 1);
	let reply, expire;
	global.fetch = () => new Promise(resolve => { reply = resolve; });
	const pending = store.dispatch(fetchMyLeagues());
	global.fetch = () => new Promise(resolve => { expire = resolve; });
	const stale = api('/teams');
	await store.dispatch(logout());
	assert.equal(store.getState().leagues.leagues, null);
	global.fetch = async () => Response.json({ id: 'B' });
	await store.dispatch(completeLogin('B'));
	reply(Response.json([{ id: 'private' }]));
	expire(new Response(null, { status: 401 }));
	await pending;
	await assert.rejects(stale, /Session changed/);
	assert.equal(store.getState().leagues.leagues, null);
	assert.equal(store.getState().leagues.error, null);
	assert.equal(store.getState().auth.user.id, 'B');
	assert.equal(saved, 'B');
	await store.dispatch(logout());
});

test('only confirmed deletes update team and player lists', async () => {
	global.fetch = async () => Response.json([{ id: 't', playerId: 'p' }]);
	await store.dispatch(fetchTeamsForLeague({ leagueId: 'l' }));
	await store.dispatch(fetchPlayersForTeam({ teamId: 't' }));
	for (const status of [409, 204]) {
		global.fetch = async () => new Response(null, { status });
		await store.dispatch(removeTeamFromLeague({ leagueId: 'l', teamId: 't' }));
		await store.dispatch(removePlayerFromTeam({ teamId: 't', playerId: 'p' }));
		assert.equal(store.getState().teams.teams.length, status === 409 ? 1 : 0);
		assert.equal(store.getState().players.players.length, status === 409 ? 1 : 0);
	}
});

test('role controls default to read only and scope managers to their team', () => {
	const { canManageRoster, canManageLeague } = require('../dist/tests/src/permissions');
	for (const role of ['MEMBER', 'SCOREKEEPER', 'SPECTATOR', 'TEAM_MANAGER', undefined]) {
		assert.equal(canManageLeague({ role }), false);
		assert.equal(canManageRoster({ role }, 'one'), false);
	}
	for (const role of ['OWNER', 'ADMIN']) assert.equal(canManageRoster({ role }, 'one'), true);
	const manager = { role: 'TEAM_MANAGER', managedTeamId: 'one' };
	assert.equal(canManageRoster(manager, 'one'), true);
	assert.equal(canManageRoster(manager, 'two'), false);
});

test('failed sign out clears private data and offers a storage retry', async t => {
	global.fetch = async () => Response.json({ id: 'A' });
	await store.dispatch(completeLogin('A'));
	const storage = require('expo-secure-store');
	const failure = t.mock.method(storage, 'deleteItemAsync', async () => { throw new Error('locked'); });
	await store.dispatch(logout());
	assert.equal(store.getState().auth.user, null);
	assert.equal(store.getState().auth.signOutFailed, true);
	failure.mock.restore();
	await store.dispatch(logout());
	assert.equal(saved, null);
	assert.equal(store.getState().auth.error, null);
});

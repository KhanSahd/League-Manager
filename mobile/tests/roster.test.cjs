const { test } = require('node:test');
const assert = require('node:assert/strict');
const { playerBody, validatePlayer } = require('../dist/tests/src/screens/teams/playerDraft');
const teams = require('../dist/tests/src/redux/slices/TeamsSlice');
const seasons = require('../dist/tests/src/redux/slices/SeasonsSlice');
const players = require('../dist/tests/src/redux/slices/PlayersSlice');

const draft = { firstName: ' Jo ', lastName: ' Chen ', jersey: '0', position: ' Guard ' };
test('player form trims names, accepts zero and omits optional values', () => {
	assert.equal(validatePlayer(draft, []), undefined);
	assert.deepEqual(playerBody(draft), { firstName: 'Jo', lastName: 'Chen', jerseyNumber: 0, position: 'Guard' });
	assert.deepEqual(JSON.parse(JSON.stringify(playerBody({ ...draft, jersey: ' ', position: '' }))),
		{ firstName: 'Jo', lastName: 'Chen' });
});
test('player form blocks blank names, malformed jerseys and duplicate numbers', () => {
	assert.ok(validatePlayer({ ...draft, lastName: ' ' }, []));
	for (const jersey of ['-1', '1.1', '12a', '2147483648']) assert.ok(validatePlayer({ ...draft, jersey }, []));
	assert.ok(validatePlayer(draft, [{ jerseyNumber: 0 }]));
});
for (const [label, slice, fetch, field] of [
	['teams', teams, teams.fetchTeamsForLeague, 'leagueId'],
	['seasons', seasons, seasons.fetchSeasonsForLeague, 'leagueId'],
	['players', players, players.fetchPlayersForTeam, 'teamId'],
]) {
	test(label + ' clear on switch and ignore stale replies', () => {
		const reduce = slice.default;
		const old = { [field]: 'old' }, current = { [field]: 'new' };
		let state = reduce(undefined, fetch.pending('initial', old));
		state = reduce(state, fetch.fulfilled([{ id: 'old', active: true }], 'initial', old));
		state = reduce(state, fetch.pending('slow', old));
		state = reduce(state, fetch.pending('latest', current));
		assert.equal(state[label], null);
		if (label === 'seasons') assert.equal(state.activeSeason, null);
		state = reduce(state, fetch.fulfilled([{ id: 'new' }], 'latest', current));
		state = reduce(state, fetch.fulfilled([{ id: 'old' }], 'slow', old));
		assert.deepEqual(state[label], [{ id: 'new' }]);
		state = reduce(state, fetch.pending('revoked', current));
		state = reduce(state, fetch.rejected(new Error('denied'), 'revoked', current));
		assert.equal(state[label], null);
		assert.ok(state.error);
	});
}
test('a late add cannot populate another team’s roster', () => {
	const args = { teamId: 'new' };
	const state = players.default(players.default(undefined, players.fetchPlayersForTeam.pending('read', args)),
		players.fetchPlayersForTeam.fulfilled([], 'read', args));
	assert.deepEqual(players.default(state, players.addPlayerToTeam.fulfilled({ playerId: 'p' }, 'write', { teamId: 'old' })).players, []);
});

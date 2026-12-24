const { test } = require('node:test');
const assert = require('node:assert/strict');
const { default: reduce, fetchMyLeagues, createNewLeague, updateLeagueInfo, doDeleteLeague } =
	require('../dist/tests/src/redux/slices/leaguesSlice');

const harbour = { id: 'harbour', name: 'Harbour League', role: 'OWNER' };
const city = { id: 'city', name: 'City Hoops', role: 'MEMBER' };
const load = (leagues) => reduce(reduce(undefined, fetchMyLeagues.pending('initial')),
	fetchMyLeagues.fulfilled(leagues, 'initial'));

test('a stale refresh cannot remove newly joined leagues or override updated permissions', () => {
	let state = reduce(load([harbour]), fetchMyLeagues.pending('old'));
	state = reduce(state, fetchMyLeagues.pending('new'));
	const current = [{ ...harbour, role: 'MEMBER' }, city];
	state = reduce(state, fetchMyLeagues.fulfilled(current, 'new'));
	state = reduce(state, fetchMyLeagues.fulfilled([harbour], 'old'));
	assert.deepEqual(state.leagues, current);
	assert.equal(state.loading, false);
});

test('refresh cannot undo create, edit or delete and creation is displayed once', () => {
	const changed = { ...harbour, name: 'Harbour West' };
	for (const [action, expected] of [
		[createNewLeague.fulfilled(harbour), [city, harbour]],
		[updateLeagueInfo.fulfilled(changed), [city, changed]],
		[doDeleteLeague.fulfilled(harbour), [city]],
	]) {
		let state = reduce(load([city, harbour]), fetchMyLeagues.pending('old'));
		state = reduce(state, action);
		state = reduce(state, fetchMyLeagues.fulfilled([city, harbour], 'old'));
		assert.deepEqual(state.leagues, expected);
		assert.equal(state.loading, false);
	}
});

test('offline refresh keeps the list visible and a retry clears the error', () => {
	let state = reduce(load([city]), fetchMyLeagues.pending('offline'));
	state = reduce(state, fetchMyLeagues.rejected(new Error('offline'), 'offline'));
	assert.deepEqual(state.leagues, [city]);
	assert.ok(state.error);
	state = reduce(state, fetchMyLeagues.pending('retry'));
	assert.equal(state.error, null);
	state = reduce(state, fetchMyLeagues.fulfilled([], 'retry'));
	assert.deepEqual(state.leagues, []);
});

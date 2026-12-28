const { test } = require('node:test');
const assert = require('node:assert/strict');
const { roundRobin } = require('../dist/tests/src/api/roundRobin');
const teams = n => Array.from({ length: n }, (_, i) => ({ id: String(i), name: 'Club ' + i }));

test('six, seven and eight team seasons have 15, 21 and 28 games', () => {
	for (const [n, total] of [[6, 15], [7, 21], [8, 28]]) {
		const rounds = roundRobin(teams(n));
		assert.equal(rounds.flatMap(r => r.matches).length, total);
		assert.equal(rounds.length, n === 6 ? 5 : 7);
	}
});

test('every pair meets once, each team plays or rests once per round and home counts balance', () => {
	for (let n = 2; n <= 40; n++) {
		const clubs = teams(n);
		const rounds = roundRobin(clubs);
		const pairs = new Set();
		for (const { matches, bye } of rounds) {
			const slots = matches.flatMap(m => [m.home, m.away]);
			if (bye) slots.push(bye);
			assert.equal(slots.length, n);
			assert.deepEqual(new Set(slots), new Set(clubs));
			for (const { home, away } of matches) pairs.add([home.id, away.id].sort().join('/'));
		}
		assert.equal(pairs.size, n * (n - 1) / 2);
		for (const club of clubs) {
			assert.equal(rounds.filter(r => r.bye === club).length, n % 2);
			const home = rounds.flatMap(r => r.matches).filter(m => m.home === club).length;
			assert.ok(Math.abs(home - (n - 1 - home)) <= 1);
		}
	}
});

test('home and away mirrors every game and rotates byes again', () => {
	for (const n of [2, 7, 8]) {
		const first = roundRobin(teams(n));
		const both = roundRobin(teams(n), undefined, true);
		assert.equal(both.length, 2 * first.length);
		first.forEach(({ matches, bye }, i) => {
			const second = both[i + first.length];
			assert.deepEqual(second.bye, bye);
			assert.deepEqual(second.matches, matches.map(({ home, away }) => ({ home: away, away: home })));
		});
	}
});

test('group selection intersects entered teams and does not mutate or depend on directory order', () => {
	const clubs = teams(8);
	const group = { members: new Set(['0','2','3','other']) };
	const rounds = roundRobin(clubs, group);
	assert.deepEqual(rounds, roundRobin([clubs[3], clubs[2], clubs[0]]));
	assert.deepEqual(clubs, teams(8));
	assert.deepEqual(roundRobin(clubs, { members: new Set(['2']) }), []);
	assert.deepEqual(roundRobin([]), []);
	assert.deepEqual(roundRobin([clubs[0], clubs[0]]), []);
});

test('shared text identifies a draft and contains every matchup and bye without internal IDs', () => {
	const { draftText } = require('../dist/tests/src/api/roundRobin');
	const clubs = teams(7).map(t => ({ ...t, id: 'private-' + t.id }));
	const text = draftText('Town', 'Winter', 'Tier · Open', roundRobin(clubs));
	assert.match(text, /Town · Winter/);
	assert.match(text, /draft · Tier · Open/);
	assert.equal(text.match(/^Bye · /gm).length, 7);
	assert.equal(text.match(/^Club .* vs Club /gm).length, 21);
	assert.doesNotMatch(text, /private-/);
});

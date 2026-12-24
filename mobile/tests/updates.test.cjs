const {test} = require('node:test');
const assert = require('node:assert/strict');
const {updatesKey, updateTitle, gameUpdates} = require('../dist/tests/src/api/updates');
const game = {id:'a', revision:0, status:'SCHEDULED', updatedAt:'2026-12-23T14:00:00Z'};
test('read markers are private to each account, league and season', () => {
	const keys = [['a','l','s'],['b','l','s'],['a','m','s'],['a','l','t']];
	assert.equal(new Set(keys.map(parts => updatesKey(...parts))).size,4);
});
test('latest game changes sort by update time, with old and missing timestamps handled safely', () => {
	const other = {...game,id:'b',updatedAt:'2026-12-23T09:00:01-05:00'};
	const rows = gameUpdates([game, other, {id:'c'}], Date.parse(game.updatedAt));
	assert.deepEqual(rows.map(x=>[x.game.id,x.unread]), [['b',true],['a',false]]);
	assert.ok(gameUpdates([game,other],rows[0].time).every(x=>!x.unread));
	assert.deepEqual(gameUpdates([],0),[]);
});
test('schedule changes and score corrections have distinct labels', () => {
	assert.equal(updateTitle(game),'Game scheduled');
	assert.equal(updateTitle({...game,revision:1}),'Schedule changed');
	assert.equal(updateTitle({...game,status:'CANCELLED'}),'Game cancelled');
	assert.equal(updateTitle({...game,status:'FINAL'}),'Final score');
	assert.equal(updateTitle({...game,status:'FINAL',correctionReason:'Review'}),'Score corrected');
});

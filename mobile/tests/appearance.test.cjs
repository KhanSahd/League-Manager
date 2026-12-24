const { test } = require('node:test');
const assert = require('node:assert/strict');
const { configureStore } = require('@reduxjs/toolkit');
let value;
let broken = false;
require.cache[require.resolve('expo-secure-store')] = {
	loaded: true, exports: {
		getItemAsync: async () => value,
		setItemAsync: async (_, next) => {
			if (broken) throw new Error('Storage unavailable');
			value = next;
		},
	},
};
const { default: darkMode, selectAppearance, restoreAppearance } = require('../dist/tests/src/redux/slices/darkModeSlice');
const { store } = require('../dist/tests/src/redux/store');
const { signedOut } = require('../dist/tests/src/redux/slices/AuthSlice');
const fresh = () => configureStore({ reducer: { darkMode } });

test('appearance defaults to system and persists through logout and restart', async () => {
	value = 'unknown';
	await store.dispatch(restoreAppearance());
	assert.equal(store.getState().darkMode.preference, 'system');
	for (const mode of ['dark', 'light', 'system']) {
		await store.dispatch(selectAppearance(mode));
		store.dispatch(signedOut());
		assert.equal(store.getState().darkMode.preference, mode);
		const next = fresh();
		await next.dispatch(restoreAppearance());
		assert.equal(next.getState().darkMode.preference, mode);
	}
});

test('storage failure leaves the chosen theme visible and allows retry', async () => {
	const next = fresh();
	broken = true;
	await next.dispatch(selectAppearance('dark'));
	assert.equal(next.getState().darkMode.failed, true);
	assert.equal(next.getState().darkMode.preference, 'dark');
	broken = false;
	await next.dispatch(selectAppearance('dark'));
	assert.equal(next.getState().darkMode.failed, false);
	assert.equal(value, 'dark');
});

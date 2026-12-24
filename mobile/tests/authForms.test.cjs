const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validate, accountBody } = require('../dist/tests/src/screens/AuthScreens/fields');

const credentials = { email: ' test@example.com ', password: ' example ' };
test('reset requests only validate email and reject malformed addresses', () => {
	assert.deepEqual(validate({ email: credentials.email }), {});
	for (const email of ['', ' ', 'no-address', 'x@y@z', 'two words@example.com']) {
		assert.ok(validate({ email }).email);
	}
});
test('sign-in trims email and keeps the password exactly as entered', () => {
	assert.deepEqual(validate(credentials), {});
	assert.ok(validate({ ...credentials, password: ' ' }).password);
	assert.deepEqual(accountBody(credentials), { email: 'test@example.com', password: credentials.password });
});
test('registration requires names and matching passwords and omits confirmation from the request', () => {
	const values = { ...credentials, firstName: ' Sam ', lastName: ' Lee ', confirm: credentials.password };
	assert.deepEqual(validate(values), {});
	assert.deepEqual(Object.keys(validate({ ...values, firstName: ' ', lastName: '', confirm: 'example' })),
		['firstName', 'lastName', 'confirm']);
	assert.deepEqual(accountBody(values), { ...accountBody(credentials), firstName: 'Sam', lastName: 'Lee' });
});

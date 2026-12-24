const { test } = require('node:test');
const assert = require('node:assert/strict');
const { tokens } = require('../dist/tests/src/schedule/palette');

function luminance(hex) {
	const [r, g, b] = hex.slice(1).match(/../g).map(channel => {
		const v = parseInt(channel, 16) / 255;
		return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

for (const [theme, c] of Object.entries(tokens)) {
	test(theme + ' scheduling button label contrast', () => {
		for (const [ink, fill] of [[c.label, c.action], [c.label, c.pressed], [c.action, c.surface],
			[c.action, c.line], [c.text, c.line]]) {
			const [low, high] = [ink, fill].map(luminance).sort((a, b) => a - b);
			const ratio = (high + 0.05) / (low + 0.05);
			assert.ok(ratio >= 4.5, ink + ' on ' + fill + ' contrast ' + ratio);
		}
	});
}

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

for (const [theme, c] of Object.entries(tokens)) {
	test(theme + ' matchup names, venue, scores and secondary text remain readable over the ball', () => {
		const overlay = c.surface.slice(1).match(/../g).map((hex,i) =>
			Math.round(parseInt(hex,16)*0.91 + [151,187,238][i]*0.09));
		for (const fill of [c.surface, '#' + overlay.map(n=>n.toString(16).padStart(2,'0')).join('')]) {
			for (const ink of [c.text,c.action,c.muted]) {
				const [low,high]=[ink,fill].map(luminance).sort((a,b)=>a-b);
				assert.ok((high+0.05)/(low+0.05)>=4.5);
			}
		}
	});
}

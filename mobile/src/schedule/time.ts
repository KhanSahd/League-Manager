export function formatTime(date: Date, timeZone: string) {
	return date.toLocaleTimeString('en-US', { timeZone, hour: 'numeric', minute: '2-digit' });
}

export function formatDay(date: Date, timeZone: string) {
	return date.toLocaleDateString('en-US', { timeZone, weekday: 'short', month: 'short', day: 'numeric' });
}

export function deviceZone() {
	return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

export function zoneOptions() {
	const intl = Intl as typeof Intl & { supportedValuesOf?: (key: 'timeZone') => string[] };
	const zones = intl.supportedValuesOf?.('timeZone') ?? [
		'America/Vancouver', 'America/Edmonton', 'America/Winnipeg', 'America/Toronto',
		'America/Halifax', 'America/St_Johns', 'America/Los_Angeles', 'America/Denver',
		'America/Phoenix', 'America/Chicago', 'America/New_York', 'Europe/London',
	];
	return Array.from(new Set([deviceZone(), 'UTC', ...zones]), id => ({ id, name: id.replace(/_/g, ' ') }));
}

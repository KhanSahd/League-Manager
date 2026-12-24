import type { Game } from './games';

export function updatesKey(user: string, league: string, season: string) {
	return ['updates', user, league, season].join('.');
}

export function updateTitle(game: Game) {
	if (game.status === 'CANCELLED') return 'Game cancelled';
	if (game.status === 'FINAL') return game.correctionReason ? 'Score corrected' : 'Final score';
	return game.revision ? 'Schedule changed' : 'Game scheduled';
}

// Use server time, independent of the device clock and the fixture date.
export function gameUpdates(games: Game[], seen: number) {
	return games.flatMap(game => {
		const time = Date.parse(game.updatedAt ?? '');
		return Number.isFinite(time) ? [{ game, time, unread: time > seen }] : [];
	}).sort((a, b) => b.time - a.time || a.game.id.localeCompare(b.game.id));
}

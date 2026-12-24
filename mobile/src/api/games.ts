import { api } from './client';
import type { Season, Team } from '../../types';

export type Fixture = {
	homeTeamId: string;
	awayTeamId: string;
	startsAt: string;
	timeZone: string;
	venue: string;
};

export type Game = Fixture & {
	id: string;
	leagueId: string;
	seasonId: string;
	homeTeamName: string;
	awayTeamName: string;
	status: 'SCHEDULED' | 'CANCELLED' | 'FINAL';
	homeScore?: number | null;
	awayScore?: number | null;
	correctionReason?: string | null;
	cancellationReason?: string | null;
	revision: number;
	updatedAt?: string;
};

function path(leagueId: string, seasonId: string) {
	return '/leagues/' + leagueId + '/seasons/' + seasonId + '/games';
}

export function upcomingGames(leagueId: string, seasonId: string, now: Date) {
	return api<Game[]>(path(leagueId, seasonId) + '?from=' + encodeURIComponent(now.toISOString()));
}

export function seasonGames(leagueId: string, seasonId: string) {
	return api<Game[]>(path(leagueId, seasonId));
}

export function groupGames(games: Game[], now: number) {
	const upcoming: Game[] = [];
	const cancelled: Game[] = [];
	const finals: Game[] = [];
	const past: Game[] = [];
	for (const game of games) {
		if (game.status === 'FINAL') finals.push(game);
		else if (game.status === 'CANCELLED') cancelled.push(game);
		else if (Date.parse(game.startsAt) >= now) upcoming.push(game);
		else past.push(game);
	}
	return { upcoming, cancelled, past: past.reverse(), finals: finals.reverse() };
}

function gamePath(game: Game) {
	return path(game.leagueId, game.seasonId) + '/' + game.id;
}

export function editGame(game: Game, draft: Fixture) {
	const { homeTeamId, awayTeamId, startsAt, timeZone, venue } = draft;
	return api<Game>(gamePath(game), {
		method: 'PUT',
		body: JSON.stringify({ homeTeamId, awayTeamId, startsAt, timeZone, venue: venue.trim(), revision: game.revision }),
	});
}

export function cancelGame(game: Game, reason: string) {
	return api<Game>(gamePath(game) + '/cancel', {
		method: 'POST', body: JSON.stringify({ revision: game.revision, reason: reason.trim() }),
	});
}

export type GameChange = { changedAt: string; previous: Game };

export function gameHistory(game: Game) {
	return api<GameChange[]>(gamePath(game) + '/history');
}

export function scheduleGame(leagueId: string, seasonId: string, fixture: Fixture, requestId: string) {
	return api<Game>(path(leagueId, seasonId), {
		method: 'POST',
		body: JSON.stringify({ ...fixture, requestId }),
	});
}

export function venueDate(instant: Date, timeZone: string) {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
	}).formatToParts(instant);
	return ['year', 'month', 'day'].map(key => parts.find(part => part.type === key)?.value).join('-');
}

export function validateFixture(draft: Fixture, teams: Team[], season?: Season) {
	if (!season) return 'Select a season.';
	if (![draft.homeTeamId, draft.awayTeamId].every(id => teams.some(team => team.id === id))) {
		return 'Select the home and away teams.';
	}
	if (draft.homeTeamId === draft.awayTeamId) return 'Choose two different teams.';
	if (!draft.venue.trim() || draft.venue.length > 255) return 'Enter a venue of up to 255 characters.';
	const day = venueDate(new Date(draft.startsAt), draft.timeZone);
	if (season.startsOn && day < season.startsOn) return 'The season starts on ' + season.startsOn + '.';
	if (season.endsOn && day > season.endsOn) return 'The season ends on ' + season.endsOn + '.';
}

// Keep the original key if a response is lost. Edits are a new submission.
export function submissionKey(newId: () => string) {
	let previous = '';
	let id = '';
	return (leagueId: string, seasonId: string, draft: Fixture) => {
		const signature = JSON.stringify([leagueId, seasonId, draft.homeTeamId, draft.awayTeamId,
			draft.startsAt, draft.timeZone, draft.venue.trim()]);
		if (previous !== signature) {
			id = newId();
			previous = signature;
		}
		return id;
	};
}

export function validateScore(game: Game, home: string, away: string, reason: string) {
	if (![home, away].every(s => /^\d+$/.test(s.trim()) && Number(s) <= 2147483647)) {
		return 'Enter a whole number for each team, including zero.';
	}
	if (Number(home) === Number(away)) return 'A final score needs a winner.';
	if (game.status === 'FINAL') {
		if (Number(home) === game.homeScore && Number(away) === game.awayScore) return 'Change the score to correct the result.';
		if (!reason.trim()) return 'Explain the correction for league members.';
	}
}

export function postResult(game: Game, home: string, away: string, reason: string) {
	const problem = validateScore(game, home, away, reason);
	if (problem) throw new Error(problem);
	return api<Game>(gamePath(game) + '/result', {
		method: 'PUT',
		body: JSON.stringify({ revision: game.revision, homeScore: Number(home), awayScore: Number(away),
			reason: game.status === 'FINAL' ? reason.trim() : undefined }),
	});
}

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
	status: 'SCHEDULED';
	revision: number;
};

function path(leagueId: string, seasonId: string) {
	return '/leagues/' + leagueId + '/seasons/' + seasonId + '/games';
}

export function upcomingGames(leagueId: string, seasonId: string, now: Date) {
	return api<Game[]>(path(leagueId, seasonId) + '?from=' + encodeURIComponent(now.toISOString()));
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

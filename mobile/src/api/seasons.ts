import { Season, Team } from '../../types';
import { api } from './client';

/**
 * Retrieve every season for a league, most recent first.
 * @param leagueId - The ID of the league.
 */
export async function getSeasons(leagueId: string): Promise<Season[]> {
	return api<Season[]>(`/leagues/${leagueId}/seasons`);
}

/**
 * Retrieve the league's currently active season.
 * @param leagueId - The ID of the league.
 */
export async function getActiveSeason(leagueId: string): Promise<Season> {
	return api<Season>(`/leagues/${leagueId}/seasons/active`);
}

/**
 * Start a new season for a league.
 * @param leagueId - The ID of the league.
 * @param name - The season's name (e.g. "Fall 2026").
 * @param activate - Whether this season should become the active one immediately.
 */
export async function createSeason(
	leagueId: string,
	name: string,
	activate: boolean,
): Promise<Season> {
	return api<Season>(`/leagues/${leagueId}/seasons`, {
		method: 'POST',
		body: JSON.stringify({ name, activate, startEmpty: true }),
	});
}

/**
 * Make an existing season the active one, deactivating the current one.
 * @param seasonId - The ID of the season to activate.
 */
export async function activateSeason(seasonId: string): Promise<Season> {
	return api<Season>(`/seasons/${seasonId}/activate`, {
		method: 'PUT',
	});
}

export function participatingTeams(teams: Team[], season?: Season) {
	if (!season) return [];
	if (!season.teamIds) return teams; // Pre-V12 servers included every team.
	const ids = new Set(season.teamIds);
	return teams.filter(team => ids.has(team.id));
}

export function entryChanges(teams: Team[], before: string[], after: string[]) {
	const initial = new Set(before);
	const selected = new Set(after);
	return {
		added: teams.filter(t => selected.has(t.id) && !initial.has(t.id)),
		removed: teams.filter(t => initial.has(t.id) && !selected.has(t.id)),
	};
}

export function saveEntries(leagueId: string, season: Season, teamIds: string[]) {
	if (!season.active || !season.teamIds) throw new Error('Refresh Teams before editing this season.');
	return api<Season>('/leagues/' + leagueId + '/seasons/' + season.id + '/teams', {
		method: 'PUT',
		body: JSON.stringify({ expectedTeamIds: season.teamIds, teamIds }),
	});
}

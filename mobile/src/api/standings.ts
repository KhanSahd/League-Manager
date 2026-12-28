import { api } from './client';

export type Rule = 'DIFFERENTIAL' | 'POINTS_FOR' | 'SHARED';

export type Standing = {
	rank: number | null;
	teamId: string;
	name: string;
	wins: number;
	losses: number;
	pointsFor: number;
	pointsAgainst: number;
	differential: number;
	winPercentage: number | null;
};

export type Table = { groups?:import('./groups').Assignment[]; tiebreak: Rule; teams: Standing[] };

export const rules: Record<Rule, string> = {
	DIFFERENTIAL: 'Point differential, then points scored',
	POINTS_FOR: 'Points scored, then point differential',
	SHARED: 'Share the rank',
};

function path(leagueId: string, seasonId: string) {
	return '/leagues/' + leagueId + '/seasons/' + seasonId + '/standings';
}

export function standings(leagueId: string, seasonId: string) {
	return api<Table>(path(leagueId, seasonId));
}

export function updateRule(leagueId: string, seasonId: string, expected: Rule, tiebreak: Rule) {
	return api<Table>(path(leagueId, seasonId) + '/rules', {
		method: 'PUT', body: JSON.stringify({ expected, tiebreak }),
	});
}

export function percentage(value: number | null) {
	return value === null ? '—' : value.toFixed(3).replace(/^0\./, '.');
}

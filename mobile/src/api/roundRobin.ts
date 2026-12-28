import type { Team } from '../../types';
import type { Group } from './groups';

export type Round = { matches: { home: Team; away: Team }[]; bye?: Team };

export function roundRobin(entered: Team[], group?: Group, rematches = false): Round[] {
	const teams = entered.filter(team => !group || group.members.has(team.id));
	if (teams.length < 2 || new Set(teams.map(t => t.id)).size !== teams.length) return [];
	// A stable seed prevents API ordering changes from reshuffling the draft.
	teams.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
	// Rotate an odd ring around a fixed team (or a bye). Each offset
	// appears on both sides once per team, balancing home assignments.
	const size = teams.length % 2 ? teams.length : teams.length - 1;
	const fixed = teams[size];
	const rounds: Round[] = [];
	for (let r = 0; r < size; r++) {
		const round: Round = { matches: [] };
		if (!fixed) round.bye = teams[r];
		else round.matches.push(r % 2 ? { home: fixed, away: teams[r] } : { home: teams[r], away: fixed });
		for (let i = 1; i <= Math.floor(size / 2); i++) {
			const left = teams[(r + size - i) % size];
			const right = teams[(r + i) % size];
			round.matches.push(i % 2 ? { home: left, away: right } : { home: right, away: left });
		}
		rounds.push(round);
	}
	if (!rematches) return rounds;
	return rounds.concat(rounds.map(({ matches, bye }) => ({
		bye, matches: matches.map(({ home, away }) => ({ home: away, away: home })),
	})));
}

export function draftText(league: string, season: string, group: string, rounds: Round[]) {
	return [
		league + ' · ' + season,
		'Round-robin draft · ' + (group || 'All teams'),
		'Home vs away · Dates and venues to be decided',
		...rounds.map(({ matches, bye }, i) => [
			'Round ' + (i + 1),
			...matches.map(({ home, away }) => home.name + ' vs ' + away.name),
			...(bye ? ['Bye · ' + bye.name] : []),
		].join('\n')),
	].join('\n\n');
}

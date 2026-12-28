import type { Player } from '../../types';
import { api } from './client';

export type Scope = { leagueId: string; seasonId: string; teamId: string };
export type Entry = Player & { entryId: string };
export type Candidate = Pick<Player,'playerId'|'firstName'|'lastName'> & {
	currentTeamId: string | null;
	currentTeam: string | null;
	lastTeam: string | null;
	lastSeason: string | null;
	lastJersey: number | null;
};
export type Registration = {
	requestId: string; jerseyNumber?: number; position?: string;
} & ({ playerId: string; fromEntryId?: string } |
	{ firstName: string; lastName: string; confirmNamesake: boolean });

function base(scope: Scope) {
	return '/leagues/' + scope.leagueId + '/seasons/' + scope.seasonId + '/teams/' + scope.teamId;
}

export function roster(scope: Scope) {
	return api<Entry[]>(base(scope) + '/roster');
}

export function candidates(scope: Scope) {
	return api<Candidate[]>(base(scope) + '/candidates');
}

export function register(scope: Scope, request: Registration) {
	return api<Entry>(base(scope) + '/roster', { method: 'POST', body: JSON.stringify(request) });
}

export function removeEntry(scope: Scope, entryId: string) {
	return api<void>(base(scope) + '/roster/' + entryId, {method: 'DELETE', emptyResponse: true});
}

export function searchPlayers(players: Candidate[], text: string) {
	const terms = text.trim().toLowerCase().split(/\s+/);
	return players.filter(p => {
		const match = [p.firstName,p.lastName,p.currentTeam,p.lastTeam,p.lastSeason,p.lastJersey].join(' ').toLowerCase();
		return terms.every(term => match.includes(term));
	});
}

export function namesakes(players: Candidate[], first: string, last: string) {
	const normalize = (s: string) => s.trim().replace(/\s+/g,' ').toLowerCase();
	return players.filter(p => normalize(first) === normalize(p.firstName) && normalize(last) === normalize(p.lastName));
}

export function editPlayer(scope:Scope, expected:Entry, fields:{firstName?:string;lastName?:string;position?:string;jerseyNumber?:number}) {
	return api<Entry>(base(scope)+'/roster/'+expected.entryId,{method:'PUT',body:JSON.stringify({...fields,expected})});
}

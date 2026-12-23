import type { League } from '../types';

export function canManageLeague(league?: League) {
	return league?.role === 'OWNER' || league?.role === 'ADMIN';
}

export function canManageRoster(league: League | undefined, teamId: string) {
	return canManageLeague(league) ||
		(league?.role === 'TEAM_MANAGER' && league.managedTeamId === teamId);
}

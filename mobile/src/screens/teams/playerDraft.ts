import type { Player } from '../../../types';

export type Draft = { firstName: string; lastName: string; jersey: string; position: string };

export function validatePlayer(draft: Draft, players: Player[]) {
	if (!draft.firstName.trim() || !draft.lastName.trim()) return 'Enter a first and last name.';
	const jersey = draft.jersey.trim();
	if (jersey && (!/^\d+$/.test(jersey) || Number(jersey) > 2147483647)) return 'Enter a valid whole jersey number.';
	if (jersey && players.some(p => p.jerseyNumber === Number(jersey))) return 'That jersey number is already on this roster.';
}

export function playerBody(draft: Draft) {
	return {
		firstName: draft.firstName.trim(), lastName: draft.lastName.trim(),
		jerseyNumber: draft.jersey.trim() ? Number(draft.jersey) : undefined,
		position: draft.position.trim() || undefined,
	};
}

const roles: Record<string,string[]> = {
	Basketball:['Point guard','Shooting guard','Small forward','Power forward','Center','Guard','Forward'],
	Soccer:['Goalkeeper','Defender','Midfielder','Forward'],
	Baseball:['Pitcher','Catcher','First base','Second base','Third base','Shortstop','Left field','Center field','Right field','Designated hitter'],
	Football:['Quarterback','Running back','Wide receiver','Tight end','Offensive line','Defensive line','Linebacker','Cornerback','Safety','Kicker','Punter'],
	Tennis:['Singles','Doubles'],
	Esports:['Captain','Support','Flex','Substitute'],
};

export function positions(sport:string|undefined,current:string) {
	return Array.from(new Set([...(roles[sport ?? 'Basketball'] ?? []),...(current?[current]:[]),'']));
}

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

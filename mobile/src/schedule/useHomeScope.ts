import { useEffect, useState } from 'react';
import { getItemAsync, setItemAsync } from 'expo-secure-store';
import type { League } from '../../types';

type Selection = { leagueId: string; seasonId?: string };

// Store only the user's last selection. Membership and fixtures always come from the API.
export function useHomeScope(userId: string, leagues: League[] | null, params?: Selection) {
	const key = 'schedule.' + userId;
	const [stored, setStored] = useState<Selection | null>();
	useEffect(() => {
		let current = true;
		getItemAsync(key).then(value => {
			if (current) setStored(value ? JSON.parse(value) : null);
		}).catch(() => { if (current) setStored(null); });
		return () => { current = false; };
	}, [key]);

	const selected = params?.leagueId ? params : stored;
	const league = leagues?.find(item => item.id === selected?.leagueId) ?? leagues?.[0];
	const seasonId = league?.id === selected?.leagueId ? selected?.seasonId : undefined;
	const leagueId = league?.id;
	const ready = !!params?.leagueId || stored !== undefined;
	useEffect(() => {
		if (ready && leagueId) {
			// A preference write failure must not block viewing an authorized schedule.
			setItemAsync(key, JSON.stringify({ leagueId, seasonId })).catch(() => {});
		}
	}, [key, ready, leagueId, seasonId]);
	return { league, seasonId, ready };
}

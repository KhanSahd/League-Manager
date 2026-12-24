import { useEffect, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { AppState } from 'react-native';
import type { Season } from '../../types';
import { ApiError } from '../api/client';
import { Game, seasonGames } from '../api/games';
import { getSeasons } from '../api/seasons';

type Data = { seasons: Season[]; season?: Season; games: Game[]; updated: Date };

// Mount under a league + season key. A previous scope's data never appears during a switch.
export function useSchedule(leagueId: string, seasonId?: string) {
	const focused = useIsFocused();
	const [data, setData] = useState<Data>();
	const [error, setError] = useState('');
	const [loading, setLoading] = useState(true);
	const [attempt, setAttempt] = useState(0);
	const [now, setNow] = useState(Date.now);
	const refresh = () => setAttempt(n => n + 1);

	useEffect(() => {
		if (!focused) return;
		const subscription = AppState.addEventListener('change', state => {
			if (state === 'active') setAttempt(n => n + 1);
		});
		const timer = setInterval(() => setNow(Date.now()), 30000);
		return () => { subscription.remove(); clearInterval(timer); };
	}, [focused]);

	useEffect(() => {
		if (!focused) return;
		let current = true;
		async function load() {
			setLoading(true);
			setNow(Date.now());
			try {
				const seasons = await getSeasons(leagueId);
				if (!current) return;
				const season = seasons.find(s => s.id === seasonId) ?? seasons.find(s => s.active) ?? seasons[0];
				const games = season ? await seasonGames(leagueId, season.id) : [];
				if (current) {
					setData({ seasons, season, games, updated: new Date() });
					setError('');
				}
			} catch (e) {
				if (!current) return;
				const denied = e instanceof ApiError && [401, 403, 404].includes(e.status);
				if (denied) setData(undefined);
				setError(denied ? 'This schedule is no longer available.' : 'Couldn’t refresh the schedule. Check your connection.');
			} finally {
				if (current) setLoading(false);
			}
		}
		load();
		return () => { current = false; };
	}, [focused, leagueId, seasonId, attempt]);

	function applyChange(changed: Game) {
		setData(current => {
			if (!current || current.season?.id !== changed.seasonId || leagueId !== changed.leagueId) return current;
			const games = current.games.map(g => g.id === changed.id && g.revision <= changed.revision ? changed : g);
			games.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.id.localeCompare(b.id));
			return { ...current, games };
		});
		refresh();
	}

	return { data, error, loading, refresh, now, applyChange };
}

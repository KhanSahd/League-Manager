import { PushSettings } from '../push/PushSettings';
import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getItemAsync, setItemAsync } from 'expo-secure-store';
import { Bell, ChevronDown, ChevronRight, ChevronUp } from 'lucide-react-native';
import type { Game } from '../api/games';
import { gameUpdates, updateTitle } from '../api/updates';
import { Action, Choices, ui, usePalette } from './controls';
import { formatDay } from './time';

type Props = { league: string; name: string; storageKey: string; games: Game[]; open: (game: Game) => void };

export function GameUpdates({ league, name, storageKey, games, open }: Props) {
	const c = usePalette();
	const [settings, setSettings] = useState(false);
	const [expanded, setExpanded] = useState(false);
	const [choosing, setChoosing] = useState(false);
	const [team, setTeam] = useState('');
	const [limit, setLimit] = useState(5);
	const [seen, setSeen] = useState<number>();
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState('');

	useEffect(() => {
		let current = true;
		getItemAsync(storageKey).then(value => {
			if (current) setSeen(Number(value) || 0);
		}).catch(() => {
			if (current) {
				setSeen(0);
				setError('Couldn’t load read status. Showing all updates as new.');
			}
		});
		return () => { current = false; };
	}, [storageKey]);

	const rows = useMemo(() => gameUpdates(games, seen ?? Infinity), [games, seen]);
	const count = rows.filter(row => row.unread).length;
	const teams = new Map<string, string>();
	for (const { game } of rows) {
		teams.set(game.homeTeamId, game.homeTeamName);
		teams.set(game.awayTeamId, game.awayTeamName);
	}
	const filtered = teams.has(team);
	const visible = filtered ? rows.filter(({ game }) => game.homeTeamId === team || game.awayTeamId === team) : rows;

	async function markRead() {
		const timestamp = rows[0].time;
		setSaving(true);
		try {
			await setItemAsync(storageKey, String(timestamp));
			setSeen(timestamp);
			setError('');
		} catch {
			setError('Couldn’t save read status. Try again.');
		} finally {
			setSaving(false);
		}
	}

	return <View style={{ backgroundColor: c.surface, borderRadius: 16, paddingHorizontal: 14 }}>
		<Pressable accessibilityRole="button" accessibilityLabel={'Game updates, ' + count + ' unread'}
			accessibilityState={{ expanded }} style={[ui.row, { minHeight: 52 }]} onPress={() => setExpanded(!expanded)}>
			<Bell size={19} color={count ? c.action : c.muted} />
			<Text style={[ui.body, { color: c.text, fontWeight: '700', flex: 1 }]}>Game updates</Text>
			{count > 0 && <Text style={[ui.meta, { backgroundColor: c.action, color: c.label, fontWeight: '800',
				paddingHorizontal: 9, paddingVertical: 3, borderRadius: 14 }]}>{count > 99 ? '99+' : count}</Text>}
			{expanded ? <ChevronUp size={18} color={c.muted} /> : <ChevronDown size={18} color={c.muted} />}
		</Pressable>
		{expanded && <View style={{ paddingBottom: 12 }}>
			<Pressable accessibilityRole="button" onPress={() => setSettings(true)}
				style={[ui.row, { minHeight: 48, borderTopWidth: 1, borderColor: c.line }]}>
				<Text style={[ui.body, { color: c.action, fontWeight: '700', flex: 1 }]}>Push notifications</Text>
				<ChevronRight color={c.action} size={18} />
			</Pressable>
			{error && <Text accessibilityRole="alert" style={[ui.meta, { color: c.error }]}>{error}</Text>}
			{!rows.length ? <Text style={[ui.body, { color: c.muted }]}>
				{games.length ? 'Update times are unavailable. Refresh the schedule to try again.' : 'Game updates will appear here when games are scheduled.'}
			</Text> : <>
				<View style={[ui.wrap, { justifyContent: 'space-between' }]}>
					<Pressable accessibilityRole="button" style={[ui.row, { minHeight: 48, maxWidth: '100%' }]} onPress={() => setChoosing(true)}>
						<Text style={[ui.meta, { color: c.action, flexShrink: 1 }]}>{teams.get(team) ?? 'All teams'}</Text>
						<ChevronDown size={16} color={c.action} />
					</Pressable>
					{!filtered && count > 0 && <Pressable accessibilityRole="button" disabled={saving} onPress={markRead}
						style={{ minHeight: 48, justifyContent: 'center' }}>
						<Text style={[ui.meta, { color: c.action, fontWeight: '700' }]}>{saving ? 'Saving…' : 'Mark all read'}</Text>
					</Pressable>}
				</View>
				{visible.slice(0, limit).map(({ game, time, unread }) => {
					const date = new Date(game.startsAt);
					const score = game.status === 'FINAL' ? ' ' + game.homeScore + ' – ' + game.awayScore + ' ' : ' vs ';
					return <Pressable key={game.id} accessibilityRole="button" onPress={() => open(game)}
						style={[ui.row, { borderTopWidth: 1, borderColor: c.line, paddingVertical: 14 }]}>
						<View style={{ flex: 1, gap: 6 }}>
							<Text style={[ui.kicker, { color: unread ? c.action : c.muted }]}>
								{unread ? 'NEW · ' : ''}{updateTitle(game).toUpperCase()}
							</Text>
							<Text style={[ui.body, { color: c.text, fontWeight: '700' }]}>{game.homeTeamName}{score}{game.awayTeamName}</Text>
							<Text style={[ui.meta, { color: c.text }]}>{formatDay(date, game.timeZone)} · {date.toLocaleTimeString('en-US', { timeZone: game.timeZone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })} · {game.venue}</Text>
							<Text style={[ui.meta, { color: c.muted }]}>Updated {new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</Text>
						</View>
						<ChevronRight size={18} color={c.muted} />
					</Pressable>;
				})}
				{visible.length > limit && <Action title="Show more updates" onPress={() => setLimit(n => n + 10)} subtle />}
			</>}
		</View>}
		{settings && <PushSettings league={league} name={name} close={() => setSettings(false)} />}
		{choosing && <Modal onRequestClose={() => setChoosing(false)}>
			<SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
				<Choices title="Filter by team" selected={filtered ? team : ''} close={() => setChoosing(false)}
					options={[{ id: '', name: 'All teams' }, ...Array.from(teams, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name))]}
					choose={id => { setTeam(id); setChoosing(false); setLimit(5); }} />
			</SafeAreaView>
		</Modal>}
	</View>;
}

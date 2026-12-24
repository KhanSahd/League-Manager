import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { StackScreenProps } from '@react-navigation/stack';
import { Check, UserPlus, Users } from 'lucide-react-native';
import type { LeaguesStackParamList, Player } from '../../types';
import { useAppDispatch, useAppSelector } from '../redux/hooks';
import { clearPlayers, fetchPlayersForTeam, removePlayerFromTeam } from '../redux/slices/PlayersSlice';
import { fetchSeasonsForLeague } from '../redux/slices/SeasonsSlice';
import { canManageRoster } from '../permissions';
import { Action, ui, usePalette } from '../schedule/controls';
import { TeamMark } from '../schedule/Matchups';
import { useLeagueAction } from './leagues/LeagueForm';
import { Banner, Directory, FormModal } from './teams/Directory';
import AddPlayer from './teams/AddPlayer';

type Props = StackScreenProps<LeaguesStackParamList, 'Roster'>;

export default function Roster(props: Props) {
	return <RosterList key={props.route.params.teamId} {...props} />;
}

function RosterList({ route, navigation }: Props) {
	const { teamId, leagueId, teamName = 'Team' } = route.params;
	const dispatch = useAppDispatch();
	const c = usePalette();
	const league = useAppSelector(s => s.leagues.leagues?.find(l => l.id === leagueId));
	const roster = useAppSelector(s => s.players.teamId === teamId ? s.players : undefined);
	const seasons = useAppSelector(s => s.seasons.leagueId === leagueId ? s.seasons : undefined);
	const [mode, setMode] = useState<'add' | 'select' | 'review'>();
	const [selected, setSelected] = useState<string[]>([]);
	const { run, busy, feedback, setError } = useLeagueAction();
	const refresh = useCallback(() => {
		dispatch(fetchSeasonsForLeague({ leagueId }));
		dispatch(fetchPlayersForTeam({ teamId }));
	}, [dispatch, leagueId, teamId]);
	useFocusEffect(useCallback(() => {
		refresh();
		return () => { dispatch(clearPlayers()); };
	}, [dispatch, refresh]));

	const players = league && !seasons?.error ? roster?.players ?? null : null;
	const loading = !!(roster?.loading || seasons?.loading);
	const season = seasons?.activeSeason;
	const edit = canManageRoster(league, teamId) && !!players && !!season;
	const choosing = edit && (mode === 'select' || mode === 'review');
	const removal = players?.filter(player => selected.includes(player.playerId)) ?? [];
	const done = () => { setSelected([]); setMode(undefined); setError(''); };

	function toggle(id: string) {
		setSelected(ids => ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id]);
	}

	function remove() {
		if (!edit || !removal.length) return;
		return run('remove', async () => {
			for (const player of removal) {
				await dispatch(removePlayerFromTeam({ teamId, playerId: player.playerId })).unwrap();
				setSelected(ids => ids.filter(id => id !== player.playerId));
			}
			done();
		});
	}

	function row(player: Player) {
		const name = player.firstName + ' ' + player.lastName;
		const number = player.jerseyNumber;
		const checked = selected.includes(player.playerId);
		return (
			<Pressable disabled={!choosing} accessibilityRole={choosing ? 'checkbox' : 'text'}
				accessibilityState={choosing ? { checked } : undefined}
				accessibilityLabel={[name, number != null ? 'Jersey ' + number : '', player.position].filter(Boolean).join(', ')}
				onPress={() => toggle(player.playerId)}
				style={[ui.row, { padding: 14, gap: 14, borderRadius: 16, borderWidth: 1,
					borderColor: checked ? c.action : c.line, backgroundColor: c.surface }]}>
				<View style={{ minWidth: 48, maxWidth: '38%', minHeight: 48, justifyContent: 'center', alignItems: 'center',
					backgroundColor: '#151F2F', paddingHorizontal: 6, borderRadius: 12 }}>
					<Text style={[ui.heading, { color: '#FFAD85', fontWeight: '900', fontStyle: 'italic' }]}>
						{number != null ? number : (player.firstName[0] + player.lastName[0]).toUpperCase()}
					</Text>
				</View>
				<View style={{ flex: 1, gap: 4 }}>
					<Text style={[ui.body, { fontWeight: '700', fontSize: 18, color: c.text }]}>{name}</Text>
					{!!player.position && <Text style={[ui.meta, { color: c.muted }]}>{player.position}</Text>}
				</View>
				{choosing && <View style={{ borderColor: checked ? c.action : c.muted, borderWidth: 2, borderRadius: 8,
					width: 26, height: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: checked ? c.action : c.surface }}>
					{checked && <Check color={c.label} size={17} />}
				</View>}
			</Pressable>
		);
	}

	return <>
		<Directory<Player> title="Roster" back={choosing ? done : navigation.goBack} data={players} loading={loading}
			refresh={refresh} locked={!!mode} error={!league ? 'League unavailable.' : roster?.error || seasons?.error}
			search="Search roster" empty={edit ? 'Add the first player for this season.' : 'No players on this roster yet.'}
			keyOf={p => p.playerId} textOf={p => [p.firstName, p.lastName, p.jerseyNumber != null ? '#' + p.jerseyNumber : '', p.position].join(' ')} row={row}
			header={<>
				<Banner label={league?.name.toUpperCase() ?? 'ROSTER'} title={teamName}>
					<View style={[ui.row, { marginTop: 6 }]}>
						<TeamMark id={teamId} name={teamName} />
						<View style={{ flex: 1, gap: 4 }}>
							<Text style={[ui.body, { color: '#FFFFFF' }]}>{season?.name ?? (seasons?.error ? 'Season unavailable' : 'Active season')}</Text>
							{players && <Text style={[ui.meta, { color: '#E2E9F2' }]}>{players.length} {players.length === 1 ? 'player' : 'players'}</Text>}
						</View>
					</View>
				</Banner>
				{edit && !choosing && <View style={ui.wrap}>
					<View style={{ flexGrow: 1, flexBasis: 145 }}>
						<Action title="Add player" icon={<UserPlus color={c.label} size={19} />} disabled={loading} onPress={() => setMode('add')} />
					</View>
					{!!players.length && <View style={{ flexGrow: 1, flexBasis: 135 }}>
						<Action title="Select players" subtle disabled={loading} onPress={() => setMode('select')} />
					</View>}
				</View>}
				{choosing && <Text style={[ui.body, { color: c.muted }]}>Select players to remove from this season’s roster.</Text>}
			</>}
			footer={choosing && <View style={[ui.wrap, { padding: 12, borderTopColor: c.line, borderTopWidth: 1 }]}>
				<View style={{ flexGrow: 1 }}><Action title="Cancel" subtle onPress={done} /></View>
				<View style={{ flexGrow: 2 }}><Action title={'Review (' + removal.length + ')'} disabled={!removal.length}
					onPress={() => setMode('review')} /></View>
			</View>} />
		{edit && mode === 'add' && <AddPlayer teamId={teamId} teamName={teamName} season={season.name} players={players} close={done} />}
		{edit && mode === 'review' && <FormModal title="Remove players" busy={busy} close={() => { setError(''); setMode('select'); }}>
			<View style={ui.row}><Users color={c.action} /><Text style={[ui.heading, { color: c.text, flex: 1 }]}>{teamName} · {season.name}</Text></View>
			<Text style={[ui.body, { color: c.text }]}>These players will leave this season’s roster. Their league records will be kept.</Text>
			{removal.map(p => <Text key={p.playerId} style={[ui.body, { color: c.text }]}>
				{p.jerseyNumber != null ? '#' + p.jerseyNumber + '  ' : ''}{p.firstName} {p.lastName}
			</Text>)}
			{feedback}
			<Action title="Cancel" onPress={done} disabled={busy} />
			<Pressable accessibilityRole="button" style={{ alignItems: 'center', justifyContent: 'center', minHeight: 48 }}
				disabled={busy || !removal.length} onPress={remove}>
				<Text style={[ui.body, { color: c.error, fontWeight: '700' }]}>
					{busy ? 'Removing…' : 'Remove ' + removal.length + (removal.length === 1 ? ' player' : ' players')}
				</Text>
			</Pressable>
		</FormModal>}
	</>;
}

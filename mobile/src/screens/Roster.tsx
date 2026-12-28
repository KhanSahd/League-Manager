import { RegistrationChecks } from './teams/RegistrationChecks';
import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import type { StackScreenProps } from '@react-navigation/stack';
import { Pencil, ChevronDown, Check, UserPlus, Users } from 'lucide-react-native';
import type { LeaguesStackParamList, Season } from '../../types';
import { useAppSelector } from '../redux/hooks';
import { roster, removeEntry, type Entry } from '../api/registration';
import { getSeasons } from '../api/seasons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { canManageLeague, canManageRoster } from '../permissions';
import { Action, Choices, ui, usePalette } from '../schedule/controls';
import { TeamMark } from '../schedule/Matchups';
import { useLeagueAction } from './leagues/LeagueForm';
import { Banner, Directory, FormModal } from './teams/Directory';
import EditPlayer from './teams/EditPlayer';
import AddPlayer from './teams/AddPlayer';

type Props = StackScreenProps<LeaguesStackParamList, 'Roster'>;

export default function Roster(props: Props) {
	return <RosterList key={props.route.params.teamId} {...props} />;
}

function RosterList({ route, navigation }: Props) {
	const { teamId, leagueId, teamName = 'Team' } = route.params;

	const c = usePalette();
	const league = useAppSelector(s => s.leagues.leagues?.find(l => l.id === leagueId));
	const [selectedSeason, setSelectedSeason] = useState<string>();
	const [checks,setChecks] = useState(false);
	const [picking, setPicking] = useState(false);
	const [data, setData] = useState<{ seasons: Season[]; season: Season; players: Entry[] }>();
	const [error, setLoadError] = useState('');
	const [loading, setLoading] = useState(true);
	const [attempt, retry] = useState(0);
	const [editing,setEditing]=useState<Entry>();
	const [transfer, setTransfer] = useState<Entry>();
	const [mode, setMode] = useState<'add' | 'select' | 'review'>();
	const [selected, setSelected] = useState<string[]>([]);
	const { run, busy, feedback, setError } = useLeagueAction();
	const refresh = () => retry(n => n+1);
	const focused = useIsFocused();
	useEffect(() => {
		if (!focused) return;
		let current = true;
		async function load() {
			setLoading(true);
			setLoadError('');
			try {
				const seasons = await getSeasons(leagueId);
				if (!current) return;
				const season = seasons.find(s => s.id === selectedSeason) ?? seasons.find(s => s.active);
				if (!season) throw new Error('Missing season');
				const players = await roster({leagueId,seasonId:season.id,teamId});
				if (current) setData({ seasons, season, players });
			} catch {
				if (current) {
					setData(undefined);
					setLoadError('Couldn’t load the roster. Please try again.');
				}
			} finally {
				if (current) setLoading(false);
			}
		}
		load();
		return () => { current = false; };
	}, [leagueId, teamId, selectedSeason, attempt, focused]);

	const players = league && data ? data.players : null;
	const season = data?.season;
	const outside = season?.teamIds && !season.teamIds.includes(teamId);
	const edit = !outside && canManageRoster(league, teamId) && !!players && !!season?.active;
	const canEdit = edit && !mode && !loading;
	const choosing = edit && (mode === 'select' || mode === 'review');
	const removal = players?.filter(player => selected.includes(player.playerId)) ?? [];
	const done = () => { setSelected([]); setMode(undefined); setTransfer(undefined); setError(''); };

	function toggle(id: string) {
		setSelected(ids => ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id]);
	}

	function remove() {
		if (!edit || !removal.length) return;
		return run('remove', async () => {
			for (const player of removal) {
				await removeEntry({leagueId,teamId,seasonId:season.id},player.entryId);
				setData(old => old && ({...old,players:old.players.filter(p=>p.entryId!==player.entryId)}));
				setSelected(ids => ids.filter(id => id !== player.playerId));
			}
			done();
		});
	}

	function row(player: Entry) {
		const name = player.firstName + ' ' + player.lastName;
		const number = player.jerseyNumber;
		const checked = selected.includes(player.playerId);
		return (
			<Pressable disabled={!choosing && !canEdit} accessibilityRole={choosing ? 'checkbox' : canEdit ? 'button' : 'text'}
				accessibilityState={choosing ? { checked } : undefined}
				accessibilityLabel={[canEdit ? 'Edit player' : '', name, number != null ? 'Jersey ' + number : '', player.position].filter(Boolean).join(', ')}
				onPress={() => choosing ? toggle(player.playerId) : setEditing(player)}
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
				{canEdit && <Pencil size={20} color={c.action} />}
				{choosing && <View style={{ borderColor: checked ? c.action : c.muted, borderWidth: 2, borderRadius: 8,
					width: 26, height: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: checked ? c.action : c.surface }}>
					{checked && <Check color={c.label} size={17} />}
				</View>}
			</Pressable>
		);
	}

	return <>
		<Directory<Entry> title="Roster" back={choosing ? done : navigation.goBack} data={players} loading={loading}
			refresh={refresh} locked={!!mode || !!transfer || !!editing} error={!league ? 'League unavailable.' : error}
			search="Search roster" empty={outside ? 'This team did not enter the selected season. Choose another season to view past rosters.' : edit ? 'Register the first player for this season.' : 'No players on this roster yet.'}
			keyOf={p => p.playerId} textOf={p => [p.firstName, p.lastName, p.jerseyNumber != null ? '#' + p.jerseyNumber : '', p.position].join(' ')} row={row}
			header={<>
				<Banner label={league?.name.toUpperCase() ?? 'ROSTER'} title={teamName}>
					<Pressable accessibilityRole="button" accessibilityLabel="Browse roster seasons" disabled={loading || !data || choosing}
						onPress={() => setPicking(true)} style={[ui.row, { marginTop: 6, minHeight: 48 }]}>
						<TeamMark id={teamId} name={teamName} />
						<View style={{ flex: 1, gap: 4 }}>
							<Text style={[ui.body, { color: '#FFFFFF' }]}>{season ? season.name + (season.active ? ' · Active' : ' · Read only') : 'Roster season'}</Text>
							{players && <Text style={[ui.meta, { color: '#E2E9F2' }]}>{players.length} {players.length === 1 ? 'player' : 'players'}</Text>}
						</View>
						<ChevronDown color="white" size={18} />
					</Pressable>
				</Banner>
				{season && !outside && canManageRoster(league,teamId) && !choosing &&
					<Action title="Eligibility" subtle disabled={loading} onPress={()=>setChecks(true)} />}
				{canEdit && !!players?.length && <Text style={[ui.meta, {color:c.muted}]}>Tap a player to edit their details.</Text>}
				{edit && !choosing && <View style={ui.wrap}>
					<View style={{ flexGrow: 1, flexBasis: 145 }}>
						<Action title="Register player" icon={<UserPlus color={c.label} size={19} />} disabled={loading} onPress={() => setMode('add')} />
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
		{checks && season && canManageRoster(league,teamId) && <RegistrationChecks key={season.id}
			scope={{leagueId,seasonId:season.id,teamId}} name={teamName} season={season.name}
			admin={canManageLeague(league)} close={()=>setChecks(false)}/>}
		{picking && data && <Modal onRequestClose={() => setPicking(false)}>
			<SafeAreaView style={{flex:1,backgroundColor:c.canvas}}>
				<Choices title="Roster season" options={data.seasons.map(s => ({ id:s.id,name:s.name+(s.active?' · Active':'') }))}
					selected={season?.id} close={() => setPicking(false)} choose={id => {
						setPicking(false);
						if (id !== season?.id) { setData(undefined); setSelectedSeason(id); }
					}} />
			</SafeAreaView>
		</Modal>}
		{edit && editing && <EditPlayer scope={{leagueId,seasonId:season.id,teamId}} player={editing} players={players}
			sport={league?.sport?.name} admin={canManageLeague(league)} close={()=>setEditing(undefined)}
			saved={()=>{setEditing(undefined);setData(undefined);refresh();}} transfer={()=>{setTransfer(editing);setEditing(undefined);}}/>}
		{edit && (mode === 'add' || (transfer && canManageLeague(league))) &&
			<AddPlayer scope={{leagueId,teamId,seasonId:season.id}} teamName={teamName} season={season.name}
				players={players} transfer={transfer} close={done} saved={() => { done(); setData(undefined); refresh(); }} />}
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

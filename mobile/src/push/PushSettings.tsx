import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Bell, Check, ChevronRight } from 'lucide-react-native';
import { getTeams } from '../api/teams';
import { preference, rememberDevice, subscribe, unsubscribe, type Preference } from '../api/push';
import { Action, Choices, ui, usePalette } from '../schedule/controls';
import { LeagueForm } from '../screens/leagues/LeagueForm';
import { expoToken, installation, supported } from './native';
import { useAppSelector } from '../redux/hooks';
import { store } from '../redux/store';
import type { Team } from '../../types';

type State = { device: string; preference: Preference; teams: Team[] };

export function PushSettings({ league, name, close }: { league: string; name: string; close: () => void }) {
	const c = usePalette();
	const user = useAppSelector(s => s.auth.user?.id);
	const [state, setState] = useState<State>();
	const [error, setError] = useState('');
	const [attempt, setAttempt] = useState(0);
	const [busy, setBusy] = useState(false);
	const [denied, setDenied] = useState(false);
	const [choosing, setChoosing] = useState(false);
	const [selection, setSelection] = useState('');
	const [saved, setSaved] = useState(false);

	useEffect(() => {
		if (!supported || !user) return;
		let current = true;
		async function load(account: string) {
			const device = await installation(account);
			if (!current) return;
			const pref = await preference(device, league);
			if (!current) return;
			const teams = pref.available ? await getTeams(league) : [];
			if (current) {
				setState({ device, preference: pref, teams });
				setSelection(pref.subscribed ? pref.teamId ?? 'all' : '');
			}
		}
		load(user).catch(() => { if (current) setError('Couldn’t load push settings. Check your connection.'); });
		return () => { current = false; };
	}, [league, user, attempt]);

	async function save() {
		if (!state || busy || !user) return;
		setBusy(true);
		setError('');
		setDenied(false);
		setSaved(false);
		try {
			const { device } = state;
			if (!selection) {
				await unsubscribe(device, league);
			} else {
				const token = await expoToken(true);
				if (store.getState().auth.user?.id !== user) return;
				if (!token) {
					setDenied(true);
					return;
				}
				rememberDevice(device);
				await subscribe(device, league, token, selection === 'all' ? undefined : selection);
			}
			setState({ ...state, preference: {available: true, subscribed: !!selection,
				teamId: selection === 'all' ? null : selection} });
			setSaved(true);
		} catch {
			setError('Couldn’t save push settings. Check your connection and try again.');
		} finally {
			setBusy(false);
		}
	}

	const team = state?.teams.find(t => t.id === selection);
	function back() {
		if (busy) return;
		if (choosing) setChoosing(false);
		else close();
	}
	function choose(id: string) {
		setSelection(id);
		setChoosing(false);
		setSaved(false);
		setError('');
		setDenied(false);
	}
	return <Modal onRequestClose={back}>
		{choosing && state ? <SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
			<Choices title="Choose a team" options={state.teams} selected={selection} choose={choose} close={back} />
		</SafeAreaView> : <LeagueForm title="Push notifications" back={back} busy={busy}>
			<View style={{ backgroundColor: '#151F30', borderRadius: 18, padding: 20, gap: 10 }}>
				<View style={ui.row}><Bell size={18} color="#FFAD85" />
					<Text style={[ui.kicker, { color: '#FFAD85' }]}>THIS DEVICE</Text></View>
				<Text style={[ui.title, { color: 'white' }]}>{name}</Text>
				<Text style={[ui.body, { color: '#E3EAF4', lineHeight: 23 }]}>Get alerts for new games, schedule changes, cancellations and scores across seasons.</Text>
			</View>
			{!supported || state && !state.preference.available ? <>
				<Text style={[ui.heading, {color:c.text}]}>Push is unavailable</Text>
				<Text style={[ui.body, {color:c.muted}]}>{!supported ? 'Use a configured LockTalk build to receive alerts outside the app.' :
					'Push delivery is turned off on this server.'} Game updates are still available on Home.</Text>
				{state?.preference.subscribed && <Action title="Select Off" onPress={() => choose('')} subtle />}
			</> : state ? <>
				<View style={{ backgroundColor: c.surface, borderRadius: 16, paddingHorizontal: 14 }}>
					{[['', 'Off'], ['all', 'All league games'], ['team', team?.name ?? 'One team']].map(([id, title]) => {
						const selected = id === 'team' ? !!team : selection === id;
						return <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled: busy }}
							key={id} disabled={busy || (id === 'team' && !state.teams.length)} onPress={() => id === 'team' ? setChoosing(true) : choose(id)}
							style={[ui.row, { minHeight: 56, borderTopWidth: id ? 1 : 0, borderColor: c.line }]}>
							<Text style={[ui.body, { color: selected ? c.action : c.text, flex: 1, fontWeight: '700' }]}>{id === 'team' && !state.teams.length ? 'No teams yet' : title}</Text>
							{selected && <Check size={20} color={c.action} />}
							{id === 'team' && <ChevronRight size={18} color={c.muted} />}
						</Pressable>;
					})}
				</View>
				<Text style={[ui.meta, { color: c.muted, lineHeight: 21 }]}>Alerts hide team names and scores on your lock screen. Open an alert to see the game.</Text>
			</> : !error && <ActivityIndicator color={c.action} accessibilityLabel="Loading push settings" />}
			{denied && <>
				<Text accessibilityRole="alert" style={[ui.body, {color:c.error}]}>Allow notifications in device settings, then save again.</Text>
				<Action title="Open settings" subtle onPress={() => { Linking.openSettings().catch(() => setError('Open settings on your phone.')); }} />
			</>}
			{!!error && <Text accessibilityRole="alert" style={[ui.body, {color:c.error}]}>{error}</Text>}
			{error && !state ? <Action title="Retry" onPress={() => { setError(''); setAttempt(n => n+1); }} /> : null}
			{saved && <Text accessibilityRole="alert" style={[ui.body, {color:c.text}]}>{selection ? 'Push notifications saved.' : 'Push notifications are off.'}</Text>}
			{state && !saved && (state.preference.available || state.preference.subscribed && !selection) ?
				<Action disabled={busy} title={busy ? 'Saving…' : 'Save preferences'} onPress={save} /> :
				<Action title="Done" onPress={back} />}
		</LeagueForm>}
	</Modal>;
}

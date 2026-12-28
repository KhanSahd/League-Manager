import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView,
	Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Picker from '@react-native-community/datetimepicker';
import { randomUUID } from 'expo-crypto';
import { ArrowLeft, ArrowUpDown, CalendarDays, Clock3, MapPin } from 'lucide-react-native';
import type { League, Season, Team } from '../../types';
import { ApiError } from '../api/client';
import { getSeasons, participatingTeams } from '../api/seasons';
import { getTeams } from '../api/teams';
import { Game, editGame, scheduleGame, submissionKey, validateFixture } from '../api/games';
import { canManageLeague } from '../permissions';
import { Action, Choices, Field, ui, useAppScheme, usePalette } from './controls';
import { RoundRobinPreview } from './RoundRobinPreview';
import { deviceZone, formatDay, formatTime, zoneOptions } from './time';

type Props = {
	league: League;
	seasonId?: string;
	existing?: Game;
	backRef?: Ref<() => void>;
	reload?: () => void;
	close: () => void;
	saved: (game: Game) => void;
	openTeams: () => void;
};

const titles = { season: 'Season', home: 'Home team', away: 'Away team', zone: 'Venue time zone' };

function tomorrow() {
	const date = new Date();
	date.setDate(date.getDate() + 1);
	date.setHours(19, 0, 0, 0);
	return date;
}

export default function ScheduleGame({ league, seasonId, existing, backRef, reload, close, saved, openTeams }: Props) {
	const c = usePalette();
	const scheme = useAppScheme();
	const [directory, setTeams] = useState<Team[]>([]);
	const [seasons, setSeasons] = useState<Season[]>([]);
	const [season, setSeason] = useState(seasonId);
	const [home, setHome] = useState(existing?.homeTeamId ?? '');
	const [away, setAway] = useState(existing?.awayTeamId ?? '');
	const [venue, setVenue] = useState(existing?.venue ?? '');
	const [zone, setZone] = useState(() => existing?.timeZone ?? deviceZone());
	const [start, setStart] = useState(() => existing ? new Date(existing.startsAt) : tomorrow());
	const [picker, setPicker] = useState<'date' | 'time'>();
	const [choice, setChoice] = useState<keyof typeof titles>();
	const [loading, setLoading] = useState(true);
	const [failed, setFailed] = useState(false);
	const [attempt, setAttempt] = useState(0);
	const [error, setError] = useState('');
	const [conflict, setConflict] = useState(false);
	const [preview, setPreview] = useState(false);
	const [posting, setPosting] = useState(false);
	const busy = useRef(false);
	const [keyFor] = useState(() => submissionKey(randomUUID));
	const active = seasons.find(item => item.id === season);
	const teams = participatingTeams(directory, active);
	const allowed = canManageLeague(league);

	useEffect(() => {
		if (!allowed) return;
		let current = true;
		Promise.all([getTeams(league.id), getSeasons(league.id)]).then(([clubs, runs]) => {
			if (!current) return;
			setTeams(clubs);
			setSeasons(runs);
			setSeason(existing?.seasonId ?? runs.find(item => item.id === seasonId)?.id ?? runs.find(item => item.active)?.id ?? runs[0]?.id);
		}).catch(() => {
			if (current) setFailed(true);
		}).finally(() => {
			if (current) setLoading(false);
		});
		return () => { current = false; };
	}, [league.id, seasonId, allowed, attempt, existing?.seasonId]);

	function retry() {
		setLoading(true);
		setFailed(false);
		setAttempt(n => n + 1);
	}

	function back() {
		if (busy.current) return;
		if (choice) setChoice(undefined);
		else if (preview) setPreview(false);
		else close();
	}

	useImperativeHandle(backRef, () => back);

	async function submit() {
		if (!allowed || busy.current) return;
		const draft = { homeTeamId: home, awayTeamId: away, venue: venue.trim(),
			startsAt: existing && Date.parse(existing.startsAt) === start.getTime() ? existing.startsAt : start.toISOString(),
			timeZone: zone };
		const problem = validateFixture(draft, teams, active);
		if (!active || problem) return setError(problem || 'Select a season.');
		busy.current = true;
		setPosting(true);
		setPicker(undefined);
		setError('');
		try {
			const game = existing ? await editGame(existing, draft)
				: await scheduleGame(league.id, active.id, draft, keyFor(league.id, active.id, draft));
			saved(game);
		} catch (e) {
			if (existing && e instanceof ApiError && e.status === 409) setConflict(true);
			setError(e instanceof ApiError ? e.message : 'Couldn’t confirm the game. Retry without changing the details.');
		} finally {
			busy.current = false;
			setPosting(false);
		}
	}

	function content() {
		if (!allowed) return <Text style={{ color: c.text }}>Only league owners and admins can schedule games.</Text>;
		if (loading) return <ActivityIndicator accessibilityLabel="Loading teams and seasons" color={c.action} />;
		if (failed) return <>
			<Text accessibilityRole="alert" style={{ color: c.error }}>Couldn’t load teams and seasons.</Text>
			<Action title="Try again" onPress={retry} />
		</>;
		if (teams.length < 2 || !seasons.length) return <>
			{!existing && !!seasons.length && <Field title="Season" value={active?.name || 'Select season'} onPress={() => setChoice('season')} />}
			<Text style={[ui.body, { color: c.text }]}>
				{seasons.length ? 'Enter at least two teams in this season from Teams → Season teams.' : 'Start a season to schedule a game.'}
			</Text>
			<Action title={existing ? 'Back to game' : 'Manage teams and seasons'} onPress={openTeams} />
		</>;
		return <>
			<View pointerEvents={posting ? 'none' : 'auto'} style={{ gap: 16 }}>
				<Text style={[ui.kicker, { color: c.action }]}>{league.name.toUpperCase()}</Text>
				{existing ? <Text style={[ui.body, { color: c.muted }]}>{active?.name}</Text>
					: <Field title="Season" value={active?.name || 'Select season'} onPress={() => setChoice('season')} />}
				{!existing && active && <Action title="Preview round robin" subtle disabled={posting}
					onPress={() => { setPicker(undefined); setPreview(true); }} />}
				<View style={ui.row}>
					<View style={{ gap: 12, flex: 1 }}>
						<Field title="Home team" value={teams.find(t => t.id === home)?.name} onPress={() => setChoice('home')} />
						<Field title="Away team" value={teams.find(t => t.id === away)?.name} onPress={() => setChoice('away')} />
					</View>
					<Pressable style={[ui.icon, { borderRadius: 24, backgroundColor: c.surface }]}
						accessibilityRole="button" accessibilityLabel="Swap teams" disabled={!home && !away}
						onPress={() => { setHome(away); setAway(home); }}>
						<ArrowUpDown size={20} color={home || away ? c.action : c.muted} />
					</Pressable>
				</View>
				<View style={[ui.wrap, { borderTopWidth: 1, borderColor: c.line, paddingTop: 18 }]}>
					<Field title="Game date" icon={<CalendarDays size={18} color={c.action} />}
						value={formatDay(start, zone) + ', ' + start.toLocaleDateString('en-US', { timeZone: zone, year: 'numeric' })}
						onPress={() => setPicker('date')} />
					<Field title="Tip-off" icon={<Clock3 size={18} color={c.action} />}
						value={formatTime(start, zone)} onPress={() => setPicker('time')} />
				</View>
				{picker && <>
					<Picker key={picker} value={start} mode={picker} timeZoneName={zone}
						display={Platform.OS === 'ios' ? 'spinner' : 'default'} themeVariant={scheme ?? 'light'}
						style={{ alignSelf: 'center', width: '100%' }}
						onDismiss={() => setPicker(undefined)}
						onValueChange={(_, value) => {
							if (Platform.OS !== 'ios') setPicker(undefined);
							setStart(value);
						}} />
					{Platform.OS === 'ios' && <Action title="Done" subtle onPress={() => setPicker(undefined)} />}
				</>}
				<Field title="Venue time zone" value={zone.replace(/_/g, ' ')} onPress={() => setChoice('zone')} />
				<View style={{ gap: 7 }}>
					<Text style={[ui.meta, { color: c.muted }]}>Venue and court</Text>
					<View style={[ui.row, ui.input, { borderColor: c.line, backgroundColor: c.surface }]}>
						<MapPin color={c.action} size={18} />
						<TextInput accessibilityLabel="Venue and court" placeholder="East Gym, Court 2" editable={!posting}
							placeholderTextColor={c.muted} value={venue} onChangeText={setVenue} maxLength={255}
							style={[ui.body, { flex: 1, padding: 0, color: c.text }]} returnKeyType="done" />
					</View>
				</View>
			</View>
			{error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[ui.body, { color: c.error }]}>{error}</Text>}
			{conflict && reload ? <Action title="Refresh schedule" onPress={reload} /> :
				<Action title={existing ? (posting ? 'Saving…' : 'Save changes') : (posting ? 'Scheduling…' : 'Schedule game')}
					onPress={submit} disabled={posting} />}
		</>;
	}

	const form = (
		<SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
			{choice ? (
				<Choices title={titles[choice]} selected={({ home, away, season, zone })[choice]}
					options={choice === 'zone' ? zoneOptions() : choice === 'season' ? seasons :
						teams.filter(team => team.id !== (choice === 'home' ? away : home))}
					close={back} choose={id => {
						if (choice === 'season' && id !== season) { setHome(''); setAway(''); }
						({ home: setHome, away: setAway, season: setSeason, zone: setZone })[choice](id);
						setChoice(undefined);
						setError('');
					}} />
			) : (
				<KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
					<View style={[ui.row, { padding: 8, gap: 4 }]}>
						<Pressable style={ui.icon} accessibilityLabel="Back" accessibilityRole="button" disabled={posting} onPress={back}>
							<ArrowLeft color={c.text} />
						</Pressable>
						<Text accessibilityRole="header" style={[ui.title, { color: c.text, flex: 1 }]}>{preview ? 'Round robin' : existing ? 'Edit game' : 'Schedule game'}</Text>
					</View>
					{preview && allowed && active && !existing && !loading && !failed
						? <RoundRobinPreview key={active.id} league={league.name} season={active} teams={teams} />
						: <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ui.page}>{content()}</ScrollView>}
				</KeyboardAvoidingView>
			)}
		</SafeAreaView>
	);
	return existing ? form : <Modal visible onRequestClose={back}>{form}</Modal>;
}

import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, ChevronDown, Share2 } from 'lucide-react-native';
import { loadSnapshot, preview, type Section, type Snapshot } from '../api/seasonShare';
import { Action, Choices, ui, usePalette } from './controls';
import PublicSeason from './PublicSeason';
import { Ball } from './Matchups';

type Props = { leagueId: string; seasonId: string; initial?: Section; close: () => void };
const sections: Section[] = ['Schedule', 'Results', 'Standings'];

export function SeasonShare({ leagueId, seasonId, initial = 'Schedule', close }: Props) {
	const c = usePalette();
	const [link, setLink] = useState(false);
	const [section, setSection] = useState(initial);
	const [attempt, retry] = useState(0);
	const [snapshot, setSnapshot] = useState<Snapshot>();
	const [week, setWeek] = useState(true);
	const [team, setTeam] = useState('');
	const [venues, setVenues] = useState(false);
	const [choosing, setChoosing] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const mounted = useRef(false);
	const submitting = useRef(false);
	const unavailable = 'Sharing is unavailable. Check your league role and season.';
	const offline = 'Couldn’t verify the latest data. Check your connection and try again.';

	useEffect(() => {
		mounted.current = true;
		let current = true;
		loadSnapshot(leagueId, seasonId, section).then(result => {
			if (!current) return;
			if (result) setSnapshot(result);
			else setError(unavailable);
		}).catch(() => { if (current) setError(offline); });
		return () => { current = false; mounted.current = false; };
	}, [leagueId, seasonId, section, attempt]);

	function reload(next: Section) {
		setError('');
		setSnapshot(undefined);
		setTeam('');
		setSection(next);
		retry(n => n + 1);
	}

	const teams = new Map<string, string>();
	for (const g of snapshot?.games ?? []) {
		if ((section === 'Results') !== (g.status === 'FINAL')) continue;
		teams.set(g.homeTeamId, g.homeTeamName);
		teams.set(g.awayTeamId, g.awayTeamName);
	}
	const options = { section, week, team, venues };
	const message = snapshot ? preview(snapshot, options) : '';

	async function share() {
		if (!message || submitting.current) return;
		submitting.current = true;
		setBusy(true);
		setError('');
		try {
			const fresh = await loadSnapshot(leagueId, seasonId, section);
			if (!mounted.current) return;
			if (!fresh) {
				setSnapshot(undefined);
				setError(unavailable);
				return;
			}
			if (preview(fresh, options) !== message) {
				setSnapshot(fresh);
				setError('The preview changed. Review the latest version before sharing.');
				return;
			}
			try {
				await Share.share({ message });
			} catch {
				setError('Couldn’t open the share sheet. Try again.');
			}
		} catch {
			setSnapshot(undefined);
			setError(offline);
		} finally {
			submitting.current = false;
			if (mounted.current) setBusy(false);
		}
	}

	if (link) return <PublicSeason key={leagueId + seasonId} leagueId={leagueId} seasonId={seasonId} back={() => setLink(false)} />;

	return <SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
		{choosing ? <Choices title="Filter by team" selected={team} close={() => setChoosing(false)}
			options={[{ id: '', name: 'All teams' }, ...Array.from(teams, ([id, name]) => ({ id, name })).sort((a,b) => a.name.localeCompare(b.name))]}
			choose={id => { setTeam(id); setError(''); setChoosing(false); }} /> : <>
			<View style={[ui.row, { padding: 8 }]}>
				<Pressable accessibilityRole="button" accessibilityLabel="Back" style={ui.icon} onPress={close}>
					<ArrowLeft color={c.text} />
				</Pressable>
				<Text accessibilityRole="header" style={[ui.title, { color: c.text, flex: 1 }]}>Share season</Text>
			</View>
			<ScrollView contentContainerStyle={[ui.page, { paddingTop: 4, gap: 16 }]}>
				<Action title="Public season link" subtle disabled={busy} onPress={() => setLink(true)} />
				<Text style={[ui.kicker, {color:c.muted}]}>Share a text copy</Text>
				<View style={[ui.wrap, { gap: 4, padding: 4, backgroundColor: c.surface, borderRadius: 15 }]}>
					{sections.map(item => <Pressable key={item} accessibilityRole="tab" accessibilityState={{selected: item === section}}
						disabled={busy} onPress={() => { if (section !== item) reload(item); }}
						style={{ flexGrow: 1, minHeight: 44, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center',
							borderRadius: 11, backgroundColor: item === section ? c.action : c.surface }}>
						<Text style={[ui.meta, { fontWeight: '700', color: item === section ? c.label : c.text }]}>{item}</Text>
					</Pressable>)}
				</View>
				{!snapshot && !error && <ActivityIndicator accessibilityLabel="Loading preview" color={c.action} />}
				{snapshot && section !== 'Standings' && <View style={{ backgroundColor: c.surface, borderRadius: 16, paddingHorizontal: 16 }}>
					<Pressable disabled={busy} accessibilityRole="button" onPress={() => setChoosing(true)} style={[ui.row, { minHeight: 52 }]}>
						<Text style={[ui.body, { color: c.action, flex: 1, fontWeight: '700' }]}>{team ? teams.get(team) ?? 'Choose another team' : 'All teams'}</Text>
						<ChevronDown size={18} color={c.action} />
					</Pressable>
					{section === 'Schedule' && <>
						{[{ title: 'Next 7 days only', value: week, set: setWeek }, { title: 'Include venues', value: venues, set: setVenues }].map(row =>
							<View key={row.title} style={[ui.row, { borderTopWidth: 1, borderColor: c.line, minHeight: 54 }]}>
								<Text style={[ui.body, { flex: 1, color: c.text }]}>{row.title}</Text>
								<Switch accessibilityLabel={row.title} disabled={busy} value={row.value} trackColor={{false:c.line, true:c.action}} thumbColor={row.value ? c.label : c.muted}
									onValueChange={value => { row.set(value); setError(''); }} />
							</View>)}
					</>}
				</View>}
				{!!error && <Text accessibilityRole="alert" style={[ui.body, { color: c.error }]}>{error}</Text>}
				{!snapshot && !!error && <Action title="Try again" onPress={() => reload(section)} />}
				{snapshot && (message ? <>
					<View style={{ backgroundColor: '#151F2F', borderRadius: 18, padding: 20, gap: 14, overflow: 'hidden' }}>
						<View pointerEvents="none" style={{ position: 'absolute', right: -36, top: -52, opacity: 0.09 }}>
							<Ball size={190} color="#97BBEE" />
						</View>
						<Text style={[ui.kicker, { color: '#FFAD85' }]}>MESSAGE PREVIEW</Text>
						<Text style={[ui.body, { color: '#FFFFFF', lineHeight: 24 }]}>{message}</Text>
					</View>
					<Text style={[ui.meta, { color: c.muted, lineHeight: 20 }]}>Recipients get a text copy. Later changes won’t update it.</Text>
					<Action title={busy ? 'Checking for changes…' : 'Share ' + section.toLowerCase()} disabled={busy}
						icon={<Share2 size={18} color={busy ? c.text : c.label} />} onPress={share} />
				</> : <Text style={[ui.body, {color: c.muted}]}>{section === 'Schedule' ? week ? 'No games in the next 7 days. Turn off the time filter to see all upcoming games.' : 'No upcoming games for this selection.'
					: section === 'Results' ? 'No final scores for this selection.' : 'No teams in the standings yet.'}</Text>)}
			</ScrollView>
		</>}
	</SafeAreaView>;
}

import { GroupFilter } from './GroupFilter';
import { groupOptions, groupRows } from '../api/groups';
import { SeasonShare } from './SeasonShare';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Check, ChevronDown, ChevronUp, Trophy, Share2 } from 'lucide-react-native';
import type { League, Season } from '../../types';
import { canManageLeague } from '../permissions';
import { ApiError } from '../api/client';
import { percentage, rules, standings, updateRule, type Rule, type Standing, type Table } from '../api/standings';
import { useLeagueAction } from '../screens/leagues/LeagueForm';
import { Action, ui, usePalette } from './controls';
import { Ball } from './Matchups';

function TeamRow({ team, compact }: { team: Standing; compact: boolean }) {
	const c = usePalette();
	const [expanded, setExpanded] = useState(false);
	const record = team.wins + '–' + team.losses;
	const diff = (team.differential > 0 ? '+' : '') + team.differential;
	const pct = percentage(team.winPercentage);
	const label = [team.rank ? 'Rank ' + team.rank : 'Unranked', team.name, team.wins + ' wins', team.losses + ' losses',
		team.winPercentage === null ? 'No games played' : (team.winPercentage * 100).toFixed(1) + ' percent wins',
		'Point differential ' + diff, 'Points scored ' + team.pointsFor, 'Points allowed ' + team.pointsAgainst].join(', ');
	return (
		<Pressable accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel={label}
			onPress={() => setExpanded(v => !v)} style={{ paddingVertical: 14, borderTopWidth: 1, borderColor: c.line, gap: 10 }}>
			<View style={{ flexDirection: compact ? 'column' : 'row', gap: 8, alignItems: compact ? 'stretch' : 'center' }}>
				<View style={[ui.row, { flex: compact ? undefined : 1, gap: 6 }]}>
					<Text style={[ui.body, { minWidth: 23, color: team.rank === 1 ? c.action : c.muted, fontWeight: '800' }]}>
						{team.rank ?? '–'}
					</Text>
					<Text style={[ui.body, { color: c.text, fontWeight: '700', flex: 1 }]}>{team.name}</Text>
					{expanded ? <ChevronUp color={c.muted} size={15} /> : <ChevronDown color={c.muted} size={15} />}
				</View>
				{compact ? <Text style={[ui.meta, { color: c.muted }]}>W–L {record}   ·   PCT {pct}   ·   DIFF {diff}</Text> :
					<View style={{ flexDirection: 'row' }}>
						{[record, pct, diff].map((value, i) => (
							<Text key={i} style={[ui.meta, { width: 55, textAlign: 'right', color: c.text,
								fontWeight: '700', fontVariant: ['tabular-nums'] }]}>{value}</Text>
						))}
					</View>}
			</View>
			{expanded && <View style={[ui.wrap, { backgroundColor: c.canvas, borderRadius: 12, padding: 12 }]}>
				{[['Played', team.wins + team.losses], ['Scored', team.pointsFor], ['Allowed', team.pointsAgainst]].map(([title, value]) => (
					<View key={title} style={{ flexGrow: 1, gap: 3 }}>
						<Text style={[ui.meta, { color: c.muted }]}>{title}</Text>
						<Text style={[ui.heading, { color: c.text }]}>{value}</Text>
					</View>
				))}
			</View>}
		</Pressable>
	);
}

export default function Standings({ league, season, close, initialGroup }: { initialGroup?:string; league: League; season: Season; close: () => void }) {
	const c = usePalette();
	const { width, fontScale } = useWindowDimensions();
	const compact = width / fontScale < 375 || fontScale > 1.1;
	const [table, setTable] = useState<Table>();
	const [loading, setLoading] = useState(true);
	const [failed, setFailed] = useState(false);
	const [attempt, setAttempt] = useState(0);
	const [sharing, setSharing] = useState(false);
	const [choice, setChoice] = useState<Rule>();
	const [conflict, setConflict] = useState(false);
	const { run, feedback, busy, setError } = useLeagueAction();
	const manage = canManageLeague(league);
	const [selected,select]=useState(initialGroup);
	const options=groupOptions(table?.groups ?? season.groups);
	const group=options.find(g=>g.name===selected);
	const rows=groupRows(table?.teams??[],group);
	const count = table?.teams.reduce((total, t) => total + t.wins, 0) ?? 0;

	function reset() {
		setChoice(undefined);
		setError('');
		setConflict(false);
	}
	function refresh() {
		reset();
		setLoading(true);
		setFailed(false);
		setAttempt(n => n + 1);
	}
	function back() {
		if (busy) return;
		if (sharing) setSharing(false);
		else if (choice) reset();
		else close();
	}

	useEffect(() => {
		let current = true;
		standings(league.id, season.id).then(result => {
			if (current) setTable(result);
		}).catch(() => {
			if (current) { setTable(undefined); setFailed(true); }
		}).finally(() => { if (current) setLoading(false); });
		return () => { current = false; };
	}, [league.id, season.id, attempt]);

	function save() {
		if (!choice || !table || !manage || conflict || loading) return;
		return run('save', async () => {
			try {
				setTable(await updateRule(league.id, season.id, table.tiebreak, choice));
				reset();
			} catch (error) {
				if (error instanceof ApiError && error.status === 409) setConflict(true);
				throw error;
			}
		});
	}

	return (
		<Modal visible animationType="slide" onRequestClose={back}>
			{sharing && manage ? <SeasonShare leagueId={league.id} seasonId={season.id} initial="Standings" close={back} /> :
			<SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
				<View style={[ui.row, { padding: 8 }]}>
					<Pressable accessibilityRole="button" accessibilityLabel="Back" disabled={busy} style={ui.icon} onPress={back}>
						<ArrowLeft color={c.text} />
					</Pressable>
					<Text accessibilityRole="header" style={[ui.title, { color: c.text, flex: 1 }]}>{choice ? 'Tiebreak rules' : 'Standings'}</Text>
					{manage && !choice && <Pressable accessibilityRole="button" accessibilityLabel="Share standings"
						style={ui.icon} onPress={() => setSharing(true)}><Share2 color={c.action} size={21} /></Pressable>}
				</View>
				<ScrollView contentContainerStyle={[ui.page, { paddingTop: 4, gap: 16 }]}
					refreshControl={choice ? undefined : <RefreshControl refreshing={loading && !!table} onRefresh={refresh} tintColor={c.action} />}>
					<View style={{ backgroundColor: '#151F2F', padding: 20, gap: 10, borderRadius: 18, overflow: 'hidden' }}>
						<View pointerEvents="none" style={{ position: 'absolute', right: -46, top: -40, opacity: 0.09 }}>
							<Ball size={205} color="#97BBEE" />
						</View>
						<View style={ui.row}>
							<Trophy size={19} color="#FFAD85" />
							<Text style={[ui.kicker, { color: '#FFAD85', flex: 1 }]}>{season.name.toUpperCase()}</Text>
						</View>
						<Text style={[ui.title, { color: '#FFFFFF' }]}>{league.name}</Text>
						{table && <Text style={[ui.meta, { color: '#DFE8F5' }]}>
							{table.teams.length} {table.teams.length === 1 ? 'team' : 'teams'} · {count} {count === 1 ? 'final' : 'finals'}
						</Text>}
					</View>
					{!table && loading && <ActivityIndicator accessibilityLabel="Loading standings" color={c.action} />}
					{failed && <>
						<Text accessibilityRole="alert" style={[ui.body, { color: c.error }]}>Couldn’t load standings for this season.</Text>
						<Action title="Try again" onPress={refresh} />
					</>}
					{table && (choice && manage ? <>
						<Text style={[ui.body, { color: c.text }]}>When win percentages match, how should teams rank this season?</Text>
						{(Object.keys(rules) as Rule[]).map(rule => (
							<Pressable key={rule} accessibilityRole="radio" accessibilityState={{ checked: choice === rule }}
								disabled={busy || conflict} onPress={() => setChoice(rule)}
								style={[ui.row, ui.input, { backgroundColor: c.surface, borderColor: rule === choice ? c.action : c.line }]}>
								<Text style={[ui.body, { flex: 1, color: c.text }]}>{rules[rule]}</Text>
								{choice === rule && <Check color={c.action} size={20} />}
							</Pressable>
						))}
						<Text style={[ui.meta, { color: c.muted }]}>Saving updates standings for everyone in {season.name}. Recorded scores stay the same.</Text>
						{feedback}
						{conflict ? <Action title="Refresh standings" onPress={refresh} /> :
							<Action title={busy ? 'Saving…' : 'Save rules'} onPress={save} disabled={choice === table.tiebreak || busy} />}
					</> : <>
						<GroupFilter groups={options} value={group?.name} change={select}/>
						{group && <Text style={[ui.meta,{color:c.muted}]}>Group rankings include crossover games. Sharing covers the full season.</Text>}
						{!count && <Text style={[ui.body, { color: c.muted }]}>
							{table.teams.length ? 'Rankings appear after the first final score.' : 'No teams in this league yet.'}
						</Text>}
						{!!table.teams.length && <>
							<View style={{ backgroundColor: c.surface, borderRadius: 16, paddingHorizontal: 14 }}>
								<View style={[ui.row, { gap: 0, paddingVertical: 14 }]}>
									<Text style={[ui.kicker, { color: c.muted, flex: 1 }]}>#   TEAM</Text>
									{!compact && ['W–L', 'PCT', 'DIFF'].map(label => (
										<Text key={label} style={[ui.kicker, { color: c.muted, width: 55, textAlign: 'right' }]}>{label}</Text>
									))}
								</View>
								{rows.map(team => <TeamRow key={team.teamId} team={team} compact={compact} />)}
							</View>
							<Text style={[ui.meta, { color: c.muted }]}>Tap a team for games played and points scored and allowed.</Text>
						</>}
						<View style={{ gap: 8 }}>
							<Text style={[ui.kicker, { color: c.muted }]}>RANKING RULES</Text>
							<Text style={[ui.body, { color: c.text, lineHeight: 23 }]}>
								Win percentage first. {table.tiebreak === 'SHARED' ? 'Teams with equal percentages share a rank.'
									: rules[table.tiebreak] + ' break ties. Remaining ties share a rank.'}
							</Text>
						</View>
						{manage && <Action title="Edit tiebreaks" disabled={loading} subtle onPress={() => setChoice(table.tiebreak)} />}
					</>)}
				</ScrollView>
			</SafeAreaView>}
		</Modal>
	);
}

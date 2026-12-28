import { useMemo, useState } from 'react';
import { FlatList, Pressable, Share, Text, View } from 'react-native';
import { Share2 } from 'lucide-react-native';
import type { Season, Team } from '../../types';
import { groupOptions } from '../api/groups';
import { draftText, roundRobin } from '../api/roundRobin';
import { Action, ui, usePalette } from './controls';
import { GroupFilter } from './GroupFilter';

type Props = { league: string; season: Season; teams: Team[] };

export function RoundRobinPreview({ league, season, teams }: Props) {
	const c = usePalette();
	const [selected, select] = useState('');
	const [twice, setTwice] = useState(false);
	const [error, setError] = useState(false);
	const groups = useMemo(() => groupOptions(season.groups), [season.groups]);
	const group = groups.find(g => g.name === selected);
	const rounds = useMemo(() => roundRobin(teams, group, twice), [teams, group, twice]);
	const gamesPerRound = rounds[0]?.matches.length ?? 0;
	const count = teams.filter(t => !group || group.members.has(t.id)).length;
	const meta = [ui.meta, { color: c.muted }];

	async function share() {
		setError(false);
		try {
			await Share.share({ message: draftText(league, season.name, selected, rounds) });
		} catch {
			setError(true);
		}
	}

	return <FlatList data={rounds} contentContainerStyle={ui.page}
		keyExtractor={(_, index) => String(index)}
		ListHeaderComponent={<View style={{ gap: 14 }}>
			<View style={{ gap: 4 }}>
				<Text style={[ui.kicker, { color: c.action }]}>DRAFT · {season.name}</Text>
				<Text style={[ui.heading, { color: c.text }]}>{league}</Text>
				<Text style={meta}>A fresh draw for the whole season. Existing games are ignored. Nothing is scheduled or published.</Text>
			</View>
			<GroupFilter groups={groups} value={selected} change={select} />
			<View style={[ui.row, { padding: 4, borderRadius: 14, backgroundColor: c.surface }]}>
				{['Play once', 'Home & away'].map((label, index) => {
					const checked = twice === Boolean(index);
					return <Pressable key={label} accessibilityRole="radio" accessibilityState={{ checked }}
						onPress={() => setTwice(Boolean(index))}
						style={{ flex: 1, minHeight: 46, justifyContent: 'center', padding: 6,
							borderRadius: 11, backgroundColor: checked ? c.action : c.surface }}>
						<Text style={[ui.meta, { textAlign: 'center', fontWeight: '700', color: checked ? c.label : c.text }]}>{label}</Text>
					</Pressable>;
				})}
			</View>
			{!rounds.length ? <Text accessibilityRole="alert" style={meta}>
				Choose a group with at least two entered teams or select All teams.
			</Text> : <>
				<View accessibilityLiveRegion="polite" style={[ui.row, { backgroundColor: '#132238', paddingVertical: 16, borderRadius: 16 }]}>
					{[['Teams', count], ['Rounds', rounds.length], ['Games', gamesPerRound * rounds.length]].map(([label, value]) =>
						<View key={label} style={{ flex: 1, alignItems: 'center' }}>
							<Text style={[ui.title, { color: '#FFFFFF' }]}>{value}</Text>
							<Text style={[ui.meta, { color: '#D3DEEE' }]}>{label}</Text>
						</View>)}
				</View>
				<Text style={meta}>{(count - 1) * (twice ? 2 : 1)} {count === 2 && !twice ? 'game' : 'games'} per team · {
					count % 2 ? twice ? '2 byes each' : '1 bye each' : 'No byes'}</Text>
				<Action title="Share draft" subtle icon={<Share2 size={18} color={c.action} />} onPress={share} />
				{error && <Text accessibilityRole="alert" style={[ui.meta, { color: c.error }]}>Couldn’t share the draft. Try again.</Text>}
			</>}
		</View>}
		renderItem={({ item, index }) => <View style={{ backgroundColor: c.surface, borderRadius: 16, padding: 16, gap: 12 }}>
			<Text accessibilityRole="header" style={[ui.heading, { color: c.text }]}>Round {index + 1}</Text>
			<View style={ui.row}>
				<Text style={[ui.kicker, { flex: 1, color: c.muted }]}>HOME</Text>
				<Text style={[ui.kicker, { flex: 1, textAlign: 'right', color: c.muted }]}>AWAY</Text>
			</View>
			{item.matches.map(({ home, away }) => <View key={home.id} accessible
				accessibilityLabel={home.name + ' hosts ' + away.name}
				style={[ui.row, { borderTopWidth: 1, borderColor: c.line, paddingTop: 12 }]}>
				<Text style={[ui.body, { flex: 1, color: c.text }]}>{home.name}</Text>
				<Text style={meta}>vs</Text>
				<Text style={[ui.body, { flex: 1, color: c.text, textAlign: 'right' }]}>{away.name}</Text>
			</View>)}
			{item.bye && <Text style={[ui.meta, { color: c.action, fontWeight: '700' }]}>Bye · {item.bye.name}</Text>}
		</View>} />;
}

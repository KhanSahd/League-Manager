import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import type { Season, Team } from '../../../types';
import { ApiError } from '../../api/client';
import { entryChanges, saveEntries } from '../../api/seasons';
import { Action, ui, usePalette } from '../../schedule/controls';
import { TeamMark } from '../../schedule/Matchups';
import { LeagueInput, useLeagueAction } from '../leagues/LeagueForm';
import { Banner, FormModal } from './Directory';

type Props = { season: Season; teams: Team[]; leagueId: string; close: () => void; reload: () => void };

export default function SeasonTeams({ season, teams, leagueId, close, reload }: Props) {
	const c = usePalette();
	const { busy, feedback, setError, run } = useLeagueAction();
	const [initial] = useState(season);
	const before = initial.teamIds ?? [];
	const [ids, select] = useState(before);
	const [query, search] = useState('');
	const [review, setReview] = useState(false);
	const [blocked, block] = useState(false);
	const { added, removed } = entryChanges(teams, before, ids);
	const visible = teams.filter(t => t.name.toLowerCase().includes(query.trim().toLowerCase()));
	const meta = [ui.meta, { color: c.muted }];
	const back = () => {
		if (!review) return close();
		setError('');
		setReview(false);
	};
	const save = () => run('save', async () => {
		try {
			await saveEntries(leagueId, initial, ids);
			reload();
		} catch (e) {
			if (e instanceof ApiError) {
				if ([403,404,409].includes(e.status)) block(true);
				throw new Error(e.status === 403 ? 'Only league owners and admins can change entries.' : e.message);
			}
			throw new Error('Couldn’t confirm the save. Check your connection and retry.');
		}
	});
	return <FormModal key={review ? 'review' : 'choose'} title={review ? 'Review entries' : 'Season teams'}
		close={blocked ? reload : back} busy={busy}>
		<Banner label={initial.name} title={ids.length + ' of ' + teams.length + ' selected'}>
			<Text style={[ui.meta, {color:'#E2E9F2'}]}>Only selected teams appear in standings, scheduling and player registration.</Text>
		</Banner>
		{review ? <>
			{[ {title:'Entering', rows:added}, {title:'Leaving', rows:removed} ].map(group =>
				group.rows.length > 0 && <View key={group.title} style={{gap:10}}>
					<Text style={[ui.kicker, {color:c.action}]}>{group.title} · {group.rows.length}</Text>
					{group.rows.map(team => <View key={team.id} style={ui.row}>
						<TeamMark id={team.id} name={team.name} />
						<Text style={[ui.body, {color:c.text, flex:1}]}>{team.name}</Text>
					</View>)}
				</View>)}
			<Text style={meta}>Past seasons stay intact. Returning teams start with an empty roster in a new season.</Text>
			{!!removed.length && <Text style={meta}>Teams with games, including cancellations, or rostered players must stay entered.</Text>}
			{feedback}
			{blocked ? <Action title="Reload teams" onPress={reload} /> : <>
				<Action title={busy ? 'Saving…' : 'Save entries'} disabled={busy} onPress={save} />
				<Action title="Edit selection" subtle disabled={busy} onPress={back} />
			</>}
		</> : <>
			<LeagueInput label="Find a team" placeholder="Search league teams" value={query} onChangeText={search} />
			<View style={[ui.wrap, {justifyContent:'space-between',alignItems:'center'}]}>
				<Pressable accessibilityRole="button" style={{minHeight:44, justifyContent:'center'}}
					onPress={() => select(teams.map(t => t.id))}>
					<Text style={[ui.body, {color:c.action, fontWeight:'700'}]}>Select all {teams.length}</Text>
				</Pressable>
				<Action title="Review changes" disabled={!added.length && !removed.length} onPress={() => setReview(true)} />
			</View>
			{!visible.length && <Text style={meta}>No matching teams.</Text>}
			{visible.map(team => {
				const checked = ids.includes(team.id);
				return <Pressable key={team.id} accessibilityRole="checkbox" accessibilityLabel={team.name}
					accessibilityState={{checked}} onPress={() => select(old => old.includes(team.id)
						? old.filter(id => id !== team.id) : [...old,team.id])}
					style={[ui.row, {padding:14, borderRadius:16, backgroundColor:c.surface,
						borderWidth:1, borderColor:checked ? c.action : c.line}]}>
					<TeamMark id={team.id} name={team.name} />
					<View style={{flex:1,gap:4}}>
						<Text style={[ui.heading, {color:c.text}]}>{team.name}</Text>
						<Text style={meta}>{before.includes(team.id) ? checked ? 'Entered' : 'Leaving' : checked ? 'Entering' : 'Not entered'}</Text>
					</View>
					<View style={{width:24,height:24,borderRadius:7,borderWidth:1,borderColor:checked ? c.action : c.muted,
						alignItems:'center',justifyContent:'center',backgroundColor:checked ? c.action : c.surface}}>
						{checked && <Check size={18} color={c.label} />}
					</View>
				</Pressable>;
			})}
		</>}
	</FormModal>;
}

import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Check, TriangleAlert } from 'lucide-react-native';
import type { League, Season, Team } from '../../../types';
import { useAppDispatch } from '../../redux/hooks';
import { activateSeasonById, createSeasonForLeague } from '../../redux/slices/SeasonsSlice';
import { createTeamForLeague, removeTeamFromLeague } from '../../redux/slices/TeamsSlice';
import { Action, ui, usePalette } from '../../schedule/controls';
import { LeagueInput, useLeagueAction } from '../leagues/LeagueForm';
import { FormModal } from './Directory';

export type TeamAction = 'add' | 'seasons' | { remove: Team };

export default function TeamActions({ action, league, seasons, close }: {
	action: TeamAction; league: League; seasons: Season[]; close: () => void;
}) {
	const dispatch = useAppDispatch();
	const c = usePalette();
	const leagueId = league.id;
	const { run, busy, feedback, setError } = useLeagueAction();
	const [name, setName] = useState('');
	const [selected, setSelected] = useState<Season>();
	const change = (text: string) => { setName(text); setSelected(undefined); setError(''); };

	if (typeof action === 'object') return (
		<FormModal title="Delete team" close={close} busy={busy}>
			<TriangleAlert size={36} color={c.error} />
			<Text style={[ui.heading, { color: c.text }]}>{action.remove.name}</Text>
			<Text style={[ui.body, { color: c.text }]}>Only unused teams can be permanently deleted. To keep a team for later, change its entry under Season teams.</Text>
			{feedback}
			<Action title="Cancel" onPress={close} disabled={busy} />
			<Pressable accessibilityRole="button" disabled={busy} style={{ alignItems: 'center', justifyContent: 'center', minHeight: 48 }}
				onPress={() => run('delete', async () => {
					await dispatch(removeTeamFromLeague({ leagueId, teamId: action.remove.id })).unwrap();
					close();
				})}>
				<Text style={[ui.body, { color: c.error, fontWeight: '700' }]}>{busy ? 'Deleting…' : 'Delete team'}</Text>
			</Pressable>
		</FormModal>
	);

	if (action === 'add') return (
		<FormModal title="Add team" close={close} busy={busy}>
			<Text style={[ui.body, { color: c.muted }]}>New teams join the active season. For a returning team, use Season teams.</Text>
			<LeagueInput label="Team name" placeholder="Falcons" value={name} autoCapitalize="words" editable={!busy} onChangeText={change} />
			{feedback}
			<Action title={busy ? 'Creating…' : 'Create team'} disabled={busy} onPress={() => {
				if (!name.trim()) return setError('Enter a team name.');
				void run('create', async () => {
					await dispatch(createTeamForLeague({ leagueId, name: name.trim() })).unwrap();
					close();
				});
			}} />
		</FormModal>
	);

	return (
		<FormModal title="Manage seasons" close={close} busy={busy}>
			<Text style={[ui.body, { color: c.muted }]}>Changing the active season switches rosters for everyone in {league.name}. Previous rosters are saved. New seasons start empty. Choose returning teams under Season teams.</Text>
			<View style={{ gap: 8 }}>
				{seasons.map(season => (
					<Pressable key={season.id} accessibilityRole="button" disabled={season.active || busy}
						accessibilityState={{ selected: selected?.id === season.id, disabled: season.active || busy }}
						onPress={() => { setSelected(selected?.id === season.id ? undefined : season); setError(''); }}
						style={[ui.row, ui.input, { backgroundColor: c.surface, borderColor: selected?.id === season.id ? c.action : c.line }]}>
						<Text style={[ui.body, { color: c.text, flex: 1 }]}>{season.name}</Text>
						{season.active && <Text style={[ui.meta, { color: c.action }]}>Active</Text>}
						{selected?.id === season.id && <Check size={20} color={c.action} />}
					</Pressable>
				))}
			</View>
			{selected && <Action title={busy ? 'Activating…' : 'Make ' + selected.name + ' active'} disabled={busy}
				onPress={() => run('activate', async () => {
					await dispatch(activateSeasonById({ leagueId, seasonId: selected.id })).unwrap();
					close();
				})} />}
			<LeagueInput label="New season name" placeholder="Winter league" value={name} editable={!busy} onChangeText={change} />
			{feedback}
			<Action title={busy && !selected ? 'Starting…' : 'Create and activate season'} disabled={busy || !name.trim() || !!selected}
				onPress={() => run('create', async () => {
					await dispatch(createSeasonForLeague({ leagueId, name: name.trim(), activate: true })).unwrap();
					close();
				})} />
		</FormModal>
	);
}

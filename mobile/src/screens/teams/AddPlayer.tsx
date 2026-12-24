import { useState } from 'react';
import { Text, View } from 'react-native';
import type { Player } from '../../../types';
import { useAppDispatch } from '../../redux/hooks';
import { addPlayerToTeam } from '../../redux/slices/PlayersSlice';
import { Action, ui, usePalette } from '../../schedule/controls';
import { LeagueInput, useLeagueAction } from '../leagues/LeagueForm';
import { FormModal } from './Directory';
import { playerBody, validatePlayer, type Draft } from './playerDraft';

export default function AddPlayer({ teamId, teamName, season, players, close }: {
	teamId: string; teamName: string; season: string; players: Player[]; close: () => void;
}) {
	const c = usePalette();
	const dispatch = useAppDispatch();
	const [draft, setDraft] = useState<Draft>({ firstName: '', lastName: '', jersey: '', position: '' });
	const { busy, feedback, setError, run } = useLeagueAction();
	function field(key: keyof Draft) {
		return { value: draft[key], editable: !busy, onChangeText: (text: string) => {
			setDraft(old => ({ ...old, [key]: text }));
			setError('');
		} };
	}
	function save() {
		const problem = validatePlayer(draft, players);
		if (problem) return setError(problem);
		return run('add', async () => {
			await dispatch(addPlayerToTeam({ teamId, ...playerBody(draft) })).unwrap();
			close();
		});
	}
	return (
		<FormModal title="Add player" busy={busy} close={close}>
			<Text style={[ui.body, { color: c.muted }]}>{teamName} · {season}</Text>
			<View style={ui.wrap}>
				<View style={{ flexGrow: 1, flexBasis: 145 }}><LeagueInput label="First name" autoCapitalize="words" {...field('firstName')} /></View>
				<View style={{ flexGrow: 1, flexBasis: 145 }}><LeagueInput label="Last name" autoCapitalize="words" {...field('lastName')} /></View>
			</View>
			<LeagueInput label="Jersey number (optional)" keyboardType="number-pad" placeholder="12" {...field('jersey')} />
			<LeagueInput label="Position (optional)" placeholder="Point guard" maxLength={50} {...field('position')} />
			{feedback}
			<Action title={busy ? 'Adding…' : 'Add to roster'} onPress={save} disabled={busy} />
		</FormModal>
	);
}

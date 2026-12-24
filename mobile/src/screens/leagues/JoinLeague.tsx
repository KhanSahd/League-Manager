import { useState } from 'react';
import { Text, View } from 'react-native';
import { Ticket } from 'lucide-react-native';
import type { StackScreenProps } from '@react-navigation/stack';
import type { LeaguesStackParamList } from '../../../types';
import { redeemInvite } from '../../api/invites';
import { fetchMyLeagues } from '../../redux/slices/leaguesSlice';
import { useAppDispatch } from '../../redux/hooks';
import { Action, ui } from '../../schedule/controls';
import { LeagueForm, LeagueInput, useLeagueAction } from './LeagueForm';

export default function JoinLeague({ navigation }: StackScreenProps<LeaguesStackParamList, 'Join Leagues'>) {
	const dispatch = useAppDispatch();
	const [code, setCode] = useState('');
	const [joined, setJoined] = useState('');
	const { run, busy, feedback, setError } = useLeagueAction();

	function submit() {
		if (!joined && !code.trim()) return setError('Enter your invite code.');
		return run('join', async () => {
			if (!joined) {
				const result = await redeemInvite(code.trim());
				setJoined(result.leagueName);
				setCode('');
			}
			const refreshed = await dispatch(fetchMyLeagues());
			if (fetchMyLeagues.rejected.match(refreshed)) {
				setError('Your membership is saved. Try refreshing your leagues.');
				return;
			}
			if (navigation.isFocused()) navigation.popToTop();
		});
	}

	return (
		<LeagueForm title={joined ? 'League joined' : 'Join a league'} back={navigation.goBack} busy={busy}>
			<View style={{ backgroundColor: '#151F2F', padding: 20, borderRadius: 18, gap: 12 }}>
				<Ticket size={36} color="#FFAD85" />
				<Text style={[ui.heading, { color: '#FFFFFF' }]}>{joined || 'Have an invite code?'}</Text>
				<Text style={[ui.body, { color: '#E2E9F2', lineHeight: 23 }]}>
					{joined ? 'You’re a member of this league.' : 'Enter the code your league organizer shared with you.'}
				</Text>
			</View>
			{!joined && <LeagueInput label="Invite code" autoCapitalize="characters" value={code} editable={!busy}
				placeholder="Enter code" onSubmitEditing={submit}
				onChangeText={value => { setCode(value.toUpperCase()); setError(''); }} />}
			{feedback}
			<Action title={joined ? (busy ? 'Refreshing…' : 'Refresh leagues') : (busy ? 'Joining…' : 'Join league')}
				onPress={submit} disabled={busy} />
		</LeagueForm>
	);
}

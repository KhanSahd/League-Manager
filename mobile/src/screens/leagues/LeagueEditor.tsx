import { SeasonGroups } from './SeasonGroups';
import { SeasonFees } from './SeasonFees';
import { useState } from 'react';
import { Pressable, Share, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TriangleAlert, UserPlus } from 'lucide-react-native';
import type { StackScreenProps } from '@react-navigation/stack';
import type { League, LeaguesStackParamList, Sport } from '../../../types';
import { createInvite } from '../../api/invites';
import { useAppDispatch, useAppSelector } from '../../redux/hooks';
import { createNewLeague, updateLeagueInfo, doDeleteLeague } from '../../redux/slices/leaguesSlice';
import { getSports } from '../../redux/slices/SportsSlice';
import { canManageLeague } from '../../permissions';
import { Action, Choices, Field, ui, usePalette } from '../../schedule/controls';
import { LeagueForm, LeagueInput, useLeagueAction } from './LeagueForm';

type Props = StackScreenProps<LeaguesStackParamList, 'LeagueEditor'>;

export default function LeagueEditor({ route, navigation }: Props) {
	const id = route.params?.leagueId;
	const league = useAppSelector(s => s.leagues.leagues?.find(item => item.id === id));
	const c = usePalette();
	if (id && !canManageLeague(league)) return (
		<LeagueForm title="Manage league" back={navigation.goBack} busy={false}>
			<Text accessibilityRole="alert" style={[ui.body, { color: c.error }]}>League settings are unavailable.</Text>
		</LeagueForm>
	);
	return <Editor key={id} league={league} navigation={navigation} />;
}

function Editor({ league, navigation }: { league?: League; navigation: Props['navigation'] }) {
	const c = usePalette();
	const dispatch = useAppDispatch();
	const { sports, loading } = useAppSelector(s => s.sports);
	const [name, setName] = useState(league?.name ?? '');
	const [sport, setSport] = useState<Sport | undefined>(league?.sport);
	const [choosing, setChoosing] = useState(false);
	const [groups,setGroups]=useState(false);
	const [fees,setFees]=useState(false);
	const [deleting, setDeleting] = useState(false);
	const [confirmation, setConfirmation] = useState('');
	const { run, busy, pending, feedback, setError } = useLeagueAction();

	function save() {
		if (!name.trim()) return setError('Enter a league name.');
		if (!sport) return setError('Select a sport.');
		return run('save', async () => {
			const data = { name: name.trim(), sport };
			if (league) await dispatch(updateLeagueInfo({ ...data, id: league.id })).unwrap();
			else await dispatch(createNewLeague(data)).unwrap();
			if (navigation.isFocused()) navigation.popToTop();
		});
	}

	function invite(current: League) {
		return run('invite', async () => {
			const invite = await createInvite(current.id, 'MEMBER');
			if (navigation.isFocused()) await Share.share({ message: 'Join ' + current.name + ' on LockTalk with invite code ' + invite.code });
		});
	}

	function cancelDelete() {
		setDeleting(false);
		setConfirmation('');
		setError('');
	}

	if (deleting && league) return (
		<LeagueForm title="Delete league" back={cancelDelete} busy={busy}>
			<TriangleAlert size={36} color={c.error} />
			<Text style={[ui.heading, { color: c.text }]}>{league.name}</Text>
			<Text style={[ui.body, { color: c.text }]}>Deleting this league removes its teams, rosters and seasons. This cannot be undone.</Text>
			<LeagueInput label="Type DELETE to confirm" value={confirmation} autoCapitalize="characters" editable={!busy}
				onChangeText={text => { setConfirmation(text); setError(''); }} />
			{feedback}
			<Action title="Cancel" onPress={cancelDelete} disabled={busy} />
			<Pressable accessibilityRole="button" disabled={busy || confirmation !== 'DELETE'}
				accessibilityState={{ disabled: busy || confirmation !== 'DELETE' }}
				style={{ minHeight: 48, justifyContent: 'center', alignItems: 'center' }}
				onPress={() => {
					if (confirmation !== 'DELETE') return;
					void run('delete', async () => {
						await dispatch(doDeleteLeague(league.id)).unwrap();
						if (navigation.isFocused()) navigation.popToTop();
					});
				}}>
				<Text style={[ui.body, { color: confirmation === 'DELETE' ? c.error : c.muted, fontWeight: '700' }]}>
					{busy ? 'Deleting…' : 'Delete league'}
				</Text>
			</Pressable>
		</LeagueForm>
	);

	if (choosing) return (
		<SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
			<Choices title="Select sport" selected={sport?.id} options={sports ?? []} close={() => setChoosing(false)}
				choose={id => { setSport(sports?.find(item => item.id === id)); setChoosing(false); setError(''); }} />
		</SafeAreaView>
	);

	return (
		<LeagueForm title={league ? 'Manage league' : 'Create league'} back={navigation.goBack} busy={busy}>
			{!league && <Text style={[ui.body, { color: c.muted }]}>Choose a name and sport. You can add teams and invite members next.</Text>}
			<LeagueInput label="League name" value={name} placeholder="Harbour League" autoCapitalize="words"
				editable={!busy} onChangeText={value => { setName(value); setError(''); }} />
			{sports?.length ? (
				<View pointerEvents={busy ? 'none' : 'auto'}>
					<Field title="Sport" value={sport?.name || 'Select sport'} onPress={() => setChoosing(true)} />
				</View>
			) : <View style={{ gap: 8 }}>
				<Text style={[ui.body, { color: c.muted }]}>{sport?.name || (loading ? 'Loading sports…' : 'No sports available.')}</Text>
				{!loading && <Action title="Reload sports" subtle onPress={() => dispatch(getSports())} disabled={busy} />}
			</View>}
			{feedback}
			<Action title={pending === 'save' ? 'Saving…' : league ? 'Save changes' : 'Create league'}
				onPress={save} disabled={busy} />
			{league && <View style={{ gap: 14, paddingTop: 20, borderTopWidth: 1, borderColor: c.line }}>
				<Action title="Fees and waivers" subtle disabled={busy} onPress={()=>setFees(true)}/>
				<Action title="Season groups (optional)" subtle disabled={busy} onPress={()=>setGroups(true)}/>
				{groups && <SeasonGroups leagueId={league.id} close={()=>setGroups(false)}/>}
				{fees && <SeasonFees leagueId={league.id} close={()=>setFees(false)}/>}
				<Action title={pending === 'invite' ? 'Creating invite…' : 'Invite members'} subtle
					icon={<UserPlus size={20} color={c.action} />} disabled={busy} onPress={() => invite(league)} />
				<Pressable accessibilityRole="button" disabled={busy} style={{ minHeight: 48, justifyContent: 'center', alignItems: 'center' }}
					onPress={() => { setError(''); setDeleting(true); }}>
					<Text style={[ui.body, { color: c.error, fontWeight: '700' }]}>Delete league</Text>
				</Pressable>
			</View>}
		</LeagueForm>
	);
}

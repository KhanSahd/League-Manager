import ScheduleGame from '../schedule/ScheduleGame';
import { Action } from '../schedule/controls';
import type { DrawerNavigationProp } from '@react-navigation/drawer';
import type { DrawerParamList } from '../../types';
import { canManageLeague } from '../permissions';
import { confirm } from '../ui/Helper';
import { Alert, View, FlatList, Pressable, Modal } from 'react-native';
import { useEffect, useState } from 'react';
import { Card } from '../ui/Card';
import { theme } from '../ui/theme';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Text } from '../ui/text';
import { EmptyState } from '../ui/EmptyState';
import Entypo from '@expo/vector-icons/Entypo';
import { useAppDispatch, useAppSelector } from '../redux/hooks';
import {
	createTeamForLeague,
	fetchTeamsForLeague,
	removeTeamFromLeague,
} from '../redux/slices/TeamsSlice';
import {
	activateSeasonById,
	createSeasonForLeague,
	fetchSeasonsForLeague,
} from '../redux/slices/SeasonsSlice';
import { LeaguesStackParamList } from '../../types';
import { RootState } from '../redux/store';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';

export default function Teams() {
	type navigationProp = StackNavigationProp<LeaguesStackParamList>;
	type routeProp = RouteProp<LeaguesStackParamList, 'Teams'>;

	const dispatch = useAppDispatch();
	const navigation = useNavigation<navigationProp>();
	const route = useRoute<routeProp>();
	const { leagueId } = route.params;

	const teams = useAppSelector((state: RootState) => state.teams.teams);
	const league = useAppSelector((state) => state.leagues.leagues?.find((l) => l.id === leagueId));
	const seasons = useAppSelector((state: RootState) => state.seasons.seasons);
	const activeSeason = useAppSelector((state: RootState) => state.seasons.activeSeason);
	const [name, setName] = useState('');
	const [creating, setCreating] = useState(false);
	const [showSeasonModal, setShowSeasonModal] = useState(false);
	const [newSeasonName, setNewSeasonName] = useState('');
	const [creatingSeason, setCreatingSeason] = useState(false);
	const [scheduling, setScheduling] = useState(false);
	const canManage = canManageLeague(league);
	const loading = useAppSelector((state: RootState) => state.teams.loading);

	async function submit() {
		if (!name.trim() || creating) return;
		setCreating(true);
		const result = await dispatch(createTeamForLeague({ leagueId, name: name.trim() }));
		setCreating(false);
		if (createTeamForLeague.rejected.match(result)) return Alert.alert('Could not create team', result.payload);
		setName('');
	}

	async function removeTeam(teamId: string) {
		if (!await confirm('Delete this team and its rosters across all seasons?')) return;
		const result = await dispatch(removeTeamFromLeague({ leagueId, teamId }));
		if (removeTeamFromLeague.rejected.match(result)) Alert.alert('Could not remove team', result.payload);
	}

	async function switchToSeason(seasonId: string) {
		const result = await dispatch(activateSeasonById({ seasonId }));
		if (activateSeasonById.rejected.match(result)) return Alert.alert('Could not activate season', result.payload);
		setShowSeasonModal(false);
	}

	async function submitNewSeason() {
		if (!newSeasonName || creatingSeason) return;
		setCreatingSeason(true);
		const result = await dispatch(createSeasonForLeague({ leagueId, name: newSeasonName, activate: true }));
		setCreatingSeason(false);
		if (createSeasonForLeague.rejected.match(result)) return Alert.alert('Could not start season', result.payload);
		setNewSeasonName('');
		setShowSeasonModal(false);
	}

	useEffect(() => {
		dispatch(fetchTeamsForLeague({ leagueId }));
		dispatch(fetchSeasonsForLeague({ leagueId }));
	}, [dispatch, leagueId]);

	return (
		<View
			style={{
				flex: 1,
				paddingHorizontal: theme.spacing.lg,
				paddingBottom: theme.spacing.lg,
				paddingTop: theme.spacing.lg,
				gap: theme.spacing.md,
			}}
		>
			<Text
				style={{
					fontSize: theme.textSize.xl,
					color: theme.colors.text,
					fontWeight: '600',
				}}
			>
				{league?.name || 'unknown'}
			</Text>

			<Pressable
				disabled={!canManage}
				onPress={() => setShowSeasonModal(true)}
				style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}
			>
				<Text style={{ color: theme.colors.primary, fontWeight: '500' }}>
					{activeSeason?.name ?? 'Loading season...'}
				</Text>
				{canManage && <Entypo name="chevron-down" size={16} color={theme.colors.primary} />}
			</Pressable>

			{canManage && <Action title="Schedule game" onPress={() => setScheduling(true)} />}
			{scheduling && league && <ScheduleGame league={league} close={() => setScheduling(false)}
				openTeams={() => setScheduling(false)}
				saved={game => {
					setScheduling(false);
					navigation.getParent<DrawerNavigationProp<DrawerParamList>>()?.navigate('HomeScreen', {
						leagueId, seasonId: game.seasonId, gameId: game.id,
					});
				}} />}
			{loading ? null : teams?.length === 0 ? (
				<EmptyState message="No teams in this league yet." />
			) : (
				<FlatList
					data={teams}
					keyExtractor={(t) => t.id}
					contentContainerStyle={{ gap: theme.spacing.sm }}
					renderItem={({ item }) => (
						<Pressable
							onPress={() =>
								navigation.navigate('Roster', { leagueId, teamId: item.id, teamName: item.name })
							}
						>
							<Card>
								<View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
									<Text
										style={{
											fontSize: theme.textSize.md,
											color: theme.colors.text,
											fontWeight: '500',
											flex: 1,
										}}
									>
										{item.name}
									</Text>
									{canManage && (
										<Entypo
											name="trash"
											size={24}
											color={theme.colors.text}
											onPress={() => removeTeam(item.id)}
										/>
									)}
								</View>
							</Card>
						</Pressable>
					)}
				/>
			)}

			{canManage && !loading && (
				<View style={{ justifyContent: 'flex-end' }}>
					<Text
						style={{
							fontSize: theme.textSize.md,
							color: theme.colors.text,
							fontWeight: '500',
							marginBottom: theme.spacing.sm,
						}}
					>
						Create Team
					</Text>
					<Input placeholder="Team name" value={name} onChangeText={setName} />

					<View style={{ height: theme.spacing.md }} />

					<Button onPress={submit} disabled={creating}>
						<Text>{creating ? 'Creating...' : 'Create Team'}</Text>
					</Button>
				</View>
			)}

			<Modal visible={showSeasonModal} animationType="slide" transparent onRequestClose={() => setShowSeasonModal(false)}>
				<View
					style={{
						flex: 1,
						justifyContent: 'flex-end',
						backgroundColor: 'rgba(0,0,0,0.4)',
					}}
				>
					<View
						style={{
							backgroundColor: theme.colors.bg,
							padding: theme.spacing.lg,
							borderTopLeftRadius: theme.radius.md,
							borderTopRightRadius: theme.radius.md,
							gap: theme.spacing.sm,
						}}
					>
						<Text style={{ fontSize: theme.textSize.lg, fontWeight: '600', color: theme.colors.text }}>
							Seasons
						</Text>

						{seasons?.map((season) => (
							<Pressable key={season.id} onPress={() => switchToSeason(season.id)}>
								<Card>
									<View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
										<Text style={{ color: theme.colors.text }}>{season.name}</Text>
										{season.active && <Text style={{ color: theme.colors.primary }}>Active</Text>}
									</View>
								</Card>
							</Pressable>
						))}

						<View style={{ height: theme.spacing.sm }} />
						<Input
							placeholder="New season name"
							value={newSeasonName}
							onChangeText={setNewSeasonName}
						/>
						<View style={{ height: theme.spacing.sm }} />
						<Button onPress={submitNewSeason} disabled={creatingSeason || !newSeasonName}>
							<Text>{creatingSeason ? 'Starting...' : 'Start New Season'}</Text>
						</Button>
						<Button variant="ghost" onPress={() => setShowSeasonModal(false)}>
							<Text>Close</Text>
						</Button>
					</View>
				</View>
			</Modal>
		</View>
	);
}

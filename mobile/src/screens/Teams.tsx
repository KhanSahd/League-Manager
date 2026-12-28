import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { StackScreenProps } from '@react-navigation/stack';
import type { DrawerNavigationProp } from '@react-navigation/drawer';
import { CalendarDays, ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react-native';
import type { DrawerParamList, LeaguesStackParamList, Team } from '../../types';
import { useAppDispatch, useAppSelector } from '../redux/hooks';
import { fetchTeamsForLeague } from '../redux/slices/TeamsSlice';
import { fetchSeasonsForLeague } from '../redux/slices/SeasonsSlice';
import { canManageLeague } from '../permissions';
import { Action, ui, usePalette } from '../schedule/controls';
import { TeamMark } from '../schedule/Matchups';
import ScheduleGame from '../schedule/ScheduleGame';
import { Banner, Directory } from './teams/Directory';
import RegistrationDesk from './teams/RegistrationDesk';
import SeasonTeams from './teams/SeasonTeams';
import SeasonPayments from './teams/SeasonPayments';
import TeamActions, { type TeamAction } from './teams/TeamActions';

type Props = StackScreenProps<LeaguesStackParamList, 'Teams'>;

export default function Teams(props: Props) {
	return <TeamList key={props.route.params.leagueId} {...props} />;
}

function TeamList({ navigation, route }: Props) {
	const { leagueId } = route.params;
	const c = usePalette();
	const dispatch = useAppDispatch();
	const league = useAppSelector(s => s.leagues.leagues?.find(l => l.id === leagueId));
	const teams = useAppSelector(s => s.teams.leagueId === leagueId ? s.teams : undefined);
	const seasons = useAppSelector(s => s.seasons.leagueId === leagueId ? s.seasons : undefined);
	const [action, setAction] = useState<TeamAction | 'schedule' | 'payments' | 'entries' | 'intake'>();
	const close = () => setAction(undefined);
	const refresh = useCallback(() => {
		dispatch(fetchTeamsForLeague({ leagueId }));
		dispatch(fetchSeasonsForLeague({ leagueId }));
	}, [dispatch, leagueId]);
	useFocusEffect(refresh);

	const manage = canManageLeague(league);
	const list = league ? teams?.teams ?? null : null;
	const active = seasons?.activeSeason;
	const entered = active?.teamIds;
	const loading = !!(teams?.loading || seasons?.loading);
	const ready = !!list && !loading;
	const error = !league ? 'League unavailable.' : teams?.error || seasons?.error;
	const seasonLabel = active?.name ?? (seasons?.seasons ? 'No active season' : seasons?.error ? 'Season unavailable' : 'Loading season…');
	return <>
		<Directory<Team> title="Teams" back={navigation.goBack} data={list} loading={loading}
			refresh={refresh} error={error} locked={!!action} search="Search teams"
			empty={manage ? 'Create your first team to start building rosters.' : 'No teams have been added to this league yet.'}
			keyOf={team => team.id} textOf={team => team.name}
			header={<>
				<Banner title={league?.name ?? 'League unavailable'} label={entered ? entered.length + ' OF ' + (list?.length ?? entered.length) + ' TEAMS ENTERED' : list ? list.length + (list.length === 1 ? ' TEAM' : ' TEAMS') : 'LEAGUE'}>
					<Pressable disabled={!manage || !seasons?.seasons || loading} accessibilityRole={manage ? 'button' : 'text'}
						accessibilityLabel={(manage ? 'Manage seasons, ' : 'Active season, ') + seasonLabel}
						style={[ui.row, { minHeight: 48 }]} onPress={() => setAction('seasons')}>
						<CalendarDays color="#FFAD85" size={19} />
						<Text style={[ui.body, { color: '#FFFFFF', flexShrink: 1 }]}>{seasonLabel}</Text>
						{manage && <ChevronDown color="#E2E9F2" size={18} />}
					</Pressable>
				</Banner>
				{manage && <View style={ui.wrap}>
					<View style={{ flexBasis: 152, flexGrow: 1 }}>
						<Action title="Schedule game" onPress={() => setAction('schedule')} />
					</View>
					<View style={{ flexBasis: 138, flexGrow: 1 }}>
						<Action title="Add team" subtle icon={<Plus size={18} color={c.action} />} disabled={!ready} onPress={() => setAction('add')} />
					</View>
				</View>}
				{manage && active && <Action title="Registration" subtle disabled={loading} onPress={()=>setAction('intake')}/>}
				{manage && active && entered && <Action title="Season teams" subtle disabled={!ready || !list.length} onPress={() => setAction('entries')} />}
				{manage && !!seasons?.seasons?.length && <Action title="Season payments" subtle onPress={() => setAction('payments')} />}
			</>}
			row={team => (
				<View style={[ui.row, { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 16, paddingRight: 6, gap: 0 }]}>
					<Pressable accessibilityRole="button" accessibilityLabel={'View ' + team.name + ' roster'}
						style={[ui.row, { padding: 14, gap: 12, flex: 1 }]}
						onPress={() => navigation.navigate('Roster', { leagueId, teamId: team.id, teamName: team.name })}>
						<TeamMark id={team.id} name={team.name} />
						<View style={{ flex: 1, gap: 4 }}>
							<Text style={[ui.heading, { color: c.text }]}>{team.name}</Text>
							<Text style={[ui.meta, { color: c.muted }]}>{entered ? entered.includes(team.id) ? 'Entered · View roster' : 'Not entered · View history' : 'View roster'}</Text>
						</View>
						<ChevronRight color={c.muted} size={19} />
					</Pressable>
					{manage && <Pressable accessibilityRole="button" accessibilityLabel={'Delete ' + team.name}
						disabled={!ready} style={ui.icon} onPress={() => setAction({ remove: team })}>
						<Trash2 color={c.muted} size={18} />
					</Pressable>}
				</View>
			)} />
		{manage && league && action && (action === 'intake'
			? active && <RegistrationDesk key={active.id} leagueId={leagueId} season={active} close={close}/>
			: action === 'entries'
			? active && list && <SeasonTeams key={active.id} season={active} teams={list} leagueId={leagueId}
				close={close} reload={() => { close(); refresh(); }} />
			: action === 'payments'
			? <SeasonPayments key={league.id} leagueId={league.id} seasons={seasons?.seasons ?? []} close={close} />
			: action === 'schedule'
			? <ScheduleGame league={league} close={close} openTeams={close} saved={game => {
				close();
				navigation.getParent<DrawerNavigationProp<DrawerParamList>>().navigate('HomeScreen',
					{ leagueId, seasonId: game.seasonId, gameId: game.id });
			}} />
			: <TeamActions action={action} league={league} seasons={seasons?.seasons ?? []} close={() => { close(); refresh(); }} />)}
	</>;
}

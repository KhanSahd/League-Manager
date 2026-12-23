import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { CalendarDays, ChevronDown, Menu, Plus, Users } from 'lucide-react-native';
import type { DrawerScreenProps } from '@react-navigation/drawer';
import type { DrawerParamList, League } from '../../types';
import { useAppDispatch, useAppSelector } from '../redux/hooks';
import { fetchMyLeagues } from '../redux/slices/leaguesSlice';
import { canManageLeague } from '../permissions';
import { Action, Choices, ui, usePalette } from '../schedule/controls';
import { Ball, Matchup, FixtureRow } from '../schedule/Matchups';
import { useHomeScope } from '../schedule/useHomeScope';
import { useSchedule } from '../schedule/useSchedule';
import ScheduleGame from '../schedule/ScheduleGame';
import type { Game } from '../api/games';

type Props = DrawerScreenProps<DrawerParamList, 'HomeScreen'>;

function Placeholder() {
	const c = usePalette();
	return (
		<View accessibilityLabel="Loading schedule" accessible accessibilityState={{ busy: true }} style={{ gap: 16 }}>
			{[245, 64, 64].map((height, i) => (
				<View key={i} style={{ height, backgroundColor: c.line, opacity: 0.6, borderRadius: 14 }} />
			))}
		</View>
	);
}

export default function Home({ navigation, route }: Props) {
	const c = usePalette();
	const dispatch = useAppDispatch();
	const { leagues, error, loading } = useAppSelector(s => s.leagues);
	const [switching, setSwitching] = useState(false);
	const userId = useAppSelector(s => s.auth.user?.id ?? '');
	const { league, seasonId, ready } = useHomeScope(userId, leagues, route.params);
	const manage = () => navigation.navigate('LeaguesScreen', { screen: 'MyLeagues', initial: false });
	return (
		<SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
			<StatusBar style="auto" />
			<View style={[ui.row, { paddingVertical: 4, paddingLeft: 18, paddingRight: 6, justifyContent: 'space-between' }]}>
				<View style={[ui.row, { gap: 6 }]}>
					<Ball size={26} color={c.action} />
					<Text style={{ color: c.text, fontWeight: '900', fontStyle: 'italic', fontSize: 20, letterSpacing: -0.8 }}>LOCKTALK</Text>
				</View>
				<Pressable accessibilityRole="button" accessibilityLabel="Open menu" style={ui.icon} onPress={() => navigation.openDrawer()}>
					<Menu color={c.text} />
				</Pressable>
			</View>
			{!ready ? <Placeholder /> : league ? (
				<LeagueHome key={JSON.stringify([userId, league.id, seasonId])} league={league}
					seasonId={seasonId} switchLeague={() => setSwitching(true)} navigation={navigation}
					gameId={route.params?.gameId} />
			) : (
				<ScrollView contentContainerStyle={ui.page}>
					{error ? <>
						<Text accessibilityRole="alert" style={[ui.body, { color: c.error }]}>Couldn’t load your leagues.</Text>
						<Action title="Try again" onPress={() => dispatch(fetchMyLeagues())} />
					</> : loading || !leagues ? <Placeholder /> : <>
						<Text style={[ui.title, { color: c.text }]}>Your season starts here</Text>
						<Text style={[ui.body, { color: c.muted }]}>Join a league to follow its schedule, or create a league to organize your own games.</Text>
						<Action title="Join with code" onPress={() => navigation.navigate('LeaguesScreen', { screen: 'Join Leagues', initial: false })} />
						<Action title="Create league" subtle onPress={() => navigation.navigate('LeaguesScreen', {
							screen: 'MyLeagues', params: { create: true }, initial: false,
						})} />
					</>}
				</ScrollView>
			)}
			{switching && (
				<Modal onRequestClose={() => setSwitching(false)}>
					<SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
						<Choices title="Your leagues" selected={league?.id} options={leagues ?? []}
							close={() => setSwitching(false)} choose={id => {
								navigation.setParams({ leagueId: id, seasonId: undefined, gameId: undefined });
								setSwitching(false);
							}} />
						<View style={{ padding: 16 }}>
							<Action title="Manage leagues" onPress={() => { setSwitching(false); manage(); }} />
						</View>
					</SafeAreaView>
				</Modal>
			)}
		</SafeAreaView>
	);
}

type LeagueProps = Pick<Props, 'navigation'> & {
	league: League; seasonId?: string; switchLeague: () => void; gameId?: string;
};

function LeagueHome({ league, seasonId, switchLeague, navigation, gameId }: LeagueProps) {
	const { data, loading, error, refresh, now } = useSchedule(league.id, seasonId);
	const c = usePalette();
	const dispatch = useAppDispatch();
	const [modal, setModal] = useState<'schedule' | 'season'>();
	const [detail, setDetail] = useState<Game>();
	const [limit, setLimit] = useState(5);
	const manager = canManageLeague(league);
	const [next, ...later] = data?.games.filter(g => Date.parse(g.startsAt) >= now) ?? [];
	const openTeams = () => {
		setModal(undefined);
		navigation.navigate('LeaguesScreen', { screen: 'Teams', params: { leagueId: league.id }, initial: false });
	};

	useEffect(() => {
		if (!gameId) return;
		Alert.alert('Game scheduled', 'The game is on the league schedule.');
		navigation.setParams({ gameId: undefined });
	}, [gameId, navigation]);

	function reload() {
		dispatch(fetchMyLeagues());
		refresh();
	}

	return <>
		<ScrollView contentContainerStyle={ui.page}
			refreshControl={<RefreshControl tintColor={c.action} refreshing={loading && !!data} onRefresh={reload} />}>
			<View>
				<Pressable accessibilityRole="button" accessibilityLabel={'Switch league, ' + league.name}
					style={[ui.row, { minHeight: 48 }]} onPress={switchLeague}>
					<Text style={[ui.title, { color: c.text, flexShrink: 1, fontSize: 28 }]}>{league.name}</Text>
					<ChevronDown color={c.text} size={22} />
				</Pressable>
				<View style={[ui.wrap, { justifyContent: 'space-between', gap: 4 }]}>
					{data?.season && (
						<Pressable accessibilityRole="button" accessibilityLabel={'Browse seasons, ' + data.season.name}
							style={[ui.row, { minHeight: 48, gap: 6, flexShrink: 1 }]} onPress={() => setModal('season')}>
							<CalendarDays color={c.muted} size={17} />
							<Text style={[ui.meta, { color: c.muted, flexShrink: 1 }]}>{data.season.name}</Text>
							<ChevronDown color={c.muted} size={15} />
						</Pressable>
					)}
					<Pressable accessibilityRole="button" style={[ui.row, { minHeight: 48, gap: 6 }]} onPress={openTeams}>
						<Users color={c.action} size={18} />
						<Text style={[ui.meta, { color: c.action, fontWeight: '700' }]}>Teams</Text>
					</Pressable>
				</View>
			</View>
			{error && <View style={{ gap: 8 }}>
				<Text accessibilityRole="alert" style={[ui.body, { color: c.error }]}>
					{error}{data ? ' Last updated ' + data.updated.toLocaleString() + '.' : ''}
				</Text>
				<Action title="Try again" onPress={reload} disabled={loading} subtle />
			</View>}
			{!data && loading && <Placeholder />}
			{data && <>
				{next ? <Matchup game={next} open={() => setDetail(next)} /> : (
					<View style={{ padding: 24, backgroundColor: c.surface, borderRadius: 16, gap: 12 }}>
						<Ball color={c.action} size={48} />
						<Text style={[ui.heading, { color: c.text }]}>{data.season ? 'No upcoming games' : 'No seasons yet'}</Text>
						<Text style={[ui.body, { color: c.muted }]}>
							{manager ? 'Set up two teams and a season, then schedule a matchup.' :
								'Games will appear here when your league publishes the schedule.'}
						</Text>
					</View>
				)}
				{manager && <Action title="Schedule game" icon={<Plus size={20} color={c.label} />} onPress={() => setModal('schedule')} />}
				{next && <View style={{ gap: 12 }}>
					<Text accessibilityRole="header" style={[ui.heading, { color: c.text }]}>Up next</Text>
					{later.length === 0 && <Text style={[ui.body, { color: c.muted }]}>No other games scheduled.</Text>}
					<View>
						{later.slice(0, limit).map(game => <FixtureRow key={game.id} game={game} open={() => setDetail(game)} />)}
					</View>
					{later.length > limit && <Action title="Show more games" subtle onPress={() => setLimit(n => n + 10)} />}
					<Text style={[ui.meta, { color: c.muted }]}>All times are local to each venue.</Text>
				</View>}
			</>}
		</ScrollView>
		{modal === 'schedule' && <ScheduleGame league={league} seasonId={data?.season?.id} close={() => setModal(undefined)}
			openTeams={openTeams} saved={game => {
				setModal(undefined);
				navigation.setParams({ leagueId: league.id, seasonId: game.seasonId, gameId: game.id });
				if (game.seasonId === seasonId) refresh();
			}} />}
		{modal === 'season' && data && <Modal onRequestClose={() => setModal(undefined)}>
			<SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
				<Choices title="Browse seasons" options={data.seasons} selected={data.season?.id} close={() => setModal(undefined)}
					choose={id => {
						navigation.setParams({ leagueId: league.id, seasonId: id });
						setModal(undefined);
					}} />
			</SafeAreaView>
		</Modal>}
		{detail && data && <Modal onRequestClose={() => setDetail(undefined)}>
			<SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
				<ScrollView contentContainerStyle={ui.page}>
					<Text style={[ui.title, { color: c.text }]}>Game details</Text>
					<Text style={[ui.body, { color: c.muted }]}>{league.name} · {data.season?.name}</Text>
					<Matchup game={detail} />
					<Text style={[ui.body, { color: c.text }]}>Home · {detail.homeTeamName}{'\n'}Away · {detail.awayTeamName}</Text>
					<Text style={[ui.body, { color: c.muted }]}>Your local time · {new Date(detail.startsAt).toLocaleString()}</Text>
					<Action title="Done" onPress={() => setDetail(undefined)} />
				</ScrollView>
			</SafeAreaView>
		</Modal>}
	</>;
}

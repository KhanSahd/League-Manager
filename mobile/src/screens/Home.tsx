import { GroupFilter } from '../schedule/GroupFilter';
import { groupOptions, groupGamesFor } from '../api/groups';
import { SeasonShare } from '../schedule/SeasonShare';
import { GameUpdates } from '../schedule/GameUpdates';
import { updatesKey } from '../api/updates';
import { Brand } from '../ui/Brand';
import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { CalendarDays, ChevronDown, Menu, Plus, Trophy, Users, Share2 } from 'lucide-react-native';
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
import { groupGames, type Game } from '../api/games';
import Standings from '../schedule/Standings';
import GameDetails from '../schedule/GameDetails';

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
	const manage = () => navigation.navigate('LeaguesScreen', { screen: 'MyLeagues' });
	return (
		<SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
			<StatusBar style="auto" />
			<View style={[ui.row, { paddingVertical: 4, paddingLeft: 18, paddingRight: 6, justifyContent: 'space-between' }]}>
				<Brand />
				<Pressable accessibilityRole="button" accessibilityLabel="Open menu" style={ui.icon} onPress={() => navigation.openDrawer()}>
					<Menu color={c.text} />
				</Pressable>
			</View>
			{!ready ? <Placeholder /> : league ? (
				<LeagueHome key={JSON.stringify([userId, league.id, seasonId, route.params?.pushDelivery])} league={league}
					seasonId={seasonId} switchLeague={() => setSwitching(true)} navigation={navigation}
					gameId={route.params?.gameId} pushGameId={route.params?.pushGameId} />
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
							screen: 'LeagueEditor', initial: false,
						})} />
					</>}
				</ScrollView>
			)}
			{switching && (
				<Modal onRequestClose={() => setSwitching(false)}>
					<SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
						<Choices title="Your leagues" selected={league?.id} options={leagues ?? []}
							close={() => setSwitching(false)} choose={id => {
								navigation.setParams({ leagueId: id, seasonId: undefined, gameId: undefined, pushGameId: undefined });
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
	league: League; seasonId?: string; switchLeague: () => void; gameId?: string; pushGameId?: string;
};

function LeagueHome({ league, seasonId, switchLeague, navigation, gameId, pushGameId }: LeagueProps) {
	const { data, loading, error, refresh, now, applyChange } = useSchedule(league.id, seasonId);
	const c = usePalette();
	const dispatch = useAppDispatch();
	const [modal, setModal] = useState<'schedule' | 'season' | 'standings' | 'share'>();
	const [detailId, setDetailId] = useState<string>();
	const account = useAppSelector(s => s.auth.user?.id);
	const readKey = account && data?.season && updatesKey(account, league.id, data.season.id);
	const detail = data?.games.find(g => g.id === (detailId ?? pushGameId));
	const setDetail = (game?: Game) => {
		if (pushGameId) navigation.setParams({ pushGameId: undefined });
		setDetailId(game?.id);
	};
	const [limit, setLimit] = useState(5);
	const manager = canManageLeague(league);
	const [selection,select]=useState<{season:string;name:string}>();
	const groups=groupOptions(data?.season?.groups);
	const group=groups.find(g=>selection?.season===data?.season?.id && g.name===selection?.name);
	const games=groupGamesFor(data?.games??[],group);
	const { upcoming, cancelled, past, finals } = groupGames(games, now);
	const [next, ...later] = upcoming;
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
				<View style={ui.row}>
					<Pressable accessibilityRole="button" accessibilityLabel={'Switch league, ' + league.name}
						style={[ui.row, { minHeight: 48, flex: 1 }]} onPress={switchLeague}>
						<Text style={[ui.title, { color: c.text, flexShrink: 1, fontSize: 28 }]}>{league.name}</Text>
						<ChevronDown color={c.text} size={22} />
					</Pressable>
					{manager && data?.season && <Pressable accessibilityLabel="Share season" accessibilityRole="button" style={ui.icon}
						onPress={() => setModal('share')}><Share2 color={c.action} size={21} /></Pressable>}
				</View>
				<View style={[ui.wrap, { justifyContent: 'space-between', gap: 4 }]}>
					{data?.season && (
						<Pressable accessibilityRole="button" accessibilityLabel={'Browse seasons, ' + data.season.name}
							style={[ui.row, { minHeight: 48, gap: 6, flexShrink: 1 }]} onPress={() => setModal('season')}>
							<CalendarDays color={c.muted} size={17} />
							<Text style={[ui.meta, { color: c.muted, flexShrink: 1 }]}>{data.season.name}</Text>
							<ChevronDown color={c.muted} size={15} />
						</Pressable>
					)}
					{data?.season && <Pressable accessibilityRole="button" style={[ui.row, { minHeight: 48, gap: 6 }]}
						onPress={() => setModal('standings')}>
						<Trophy color={c.action} size={18} />
						<Text style={[ui.meta, { color: c.action, fontWeight: '700' }]}>Standings</Text>
					</Pressable>}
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
				{data.season && <GroupFilter groups={groups} value={group?.name} change={name=>{
					select({season:data.season!.id,name});setLimit(5);
				}}/>}
				{readKey && <GameUpdates league={league.id} name={league.name} key={readKey} storageKey={readKey} games={data.games} open={setDetail} />}
				{next && <Matchup game={next} open={() => setDetail(next)} />}
				{!next && !past.length && !finals.length && (
					<View style={{ padding: 24, backgroundColor: c.surface, borderRadius: 16, gap: 12 }}>
						<Ball color={c.action} size={48} />
						<Text style={[ui.heading, { color: c.text }]}>{data.season ? 'No upcoming games' : 'No seasons yet'}</Text>
						<Text style={[ui.body, { color: c.muted }]}>
							{group ? 'No upcoming games for this group.' : data.games.length ? 'There are no more games scheduled for this season.' :
								manager ? 'Set up two teams and a season, then schedule a matchup.' :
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
				{manager && <GameGroup title="Awaiting results" games={past} open={setDetail} />}
				<GameGroup title="Recent results" games={finals} open={setDetail} />
				<GameGroup title="Cancelled games" games={cancelled} open={setDetail} />
				{!manager && <GameGroup title="Awaiting results" games={past} open={setDetail} />}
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
						navigation.setParams({ leagueId: league.id, seasonId: id, pushGameId: undefined });
						setModal(undefined);
					}} />
			</SafeAreaView>
		</Modal>}
		{modal === 'share' && manager && data?.season && <Modal animationType="slide" onRequestClose={() => setModal(undefined)}>
			<SeasonShare key={data.season.id} leagueId={league.id} seasonId={data.season.id} close={() => setModal(undefined)} />
		</Modal>}
		{modal === 'standings' && data?.season && <Standings key={data.season.id} league={league} season={data.season} initialGroup={group?.name}
			close={() => setModal(undefined)} />}
		{detail && data && <GameDetails now={now} game={detail} league={league} season={data.season?.name}
			close={() => setDetail(undefined)} reload={() => { setDetail(undefined); reload(); }}
			saved={changed => {
				setDetail(undefined);
				applyChange(changed);
				Alert.alert(changed.status === 'FINAL' ? (changed.correctionReason ? 'Score corrected' : 'Result published')
					: changed.status === 'CANCELLED' ? 'Game cancelled' : 'Game updated',
					changed.homeTeamName + ' vs ' + changed.awayTeamName);
			}} />}
	</>;
}

function GameGroup({ title, games, open }: { title: string; games: Game[]; open: (game: Game) => void }) {
	const c = usePalette();
	const [limit, setLimit] = useState(5);
	if (!games.length) return null;
	return (
		<View style={{ gap: 10 }}>
			<Text accessibilityRole="header" style={[ui.heading, { color: c.text }]}>{title}</Text>
			{games.slice(0, limit).map(game => game.status === 'FINAL'
				? <Matchup key={game.id} game={game} open={() => open(game)} />
				: <FixtureRow key={game.id} game={game} open={() => open(game)} />)}
			{games.length > limit && <Action title={'Show more ' + title.toLowerCase()} subtle onPress={() => setLimit(n => n + 10)} />}
		</View>
	);
}

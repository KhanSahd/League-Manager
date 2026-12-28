import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { CalendarDays, Menu, Settings2, Ticket, Trophy, Users } from 'lucide-react-native';
import type { StackScreenProps } from '@react-navigation/stack';
import type { DrawerNavigationProp } from '@react-navigation/drawer';
import type { DrawerParamList, League, LeaguesStackParamList } from '../../../types';
import { useAppDispatch, useAppSelector } from '../../redux/hooks';
import { fetchMyLeagues } from '../../redux/slices/leaguesSlice';
import { canManageLeague } from '../../permissions';
import { Action, ui, usePalette } from '../../schedule/controls';
import { Brand } from '../../ui/Brand';
import { LeagueMark } from './LeagueMark';

type Props = StackScreenProps<LeaguesStackParamList, 'MyLeagues'>;

function LeagueCard({ league, navigation }: { league: League; navigation: Props['navigation'] }) {
	const c = usePalette();
	const role = league.role.toLowerCase().replace(/_/g, ' ');
	return (
		<View style={{ backgroundColor: c.surface, borderRadius: 18, borderWidth: 1, borderColor: c.line }}>
			<View style={[ui.row, { padding: 16, paddingRight: 8, gap: 12 }]}>
				<LeagueMark league={league} />
				<View style={{ flex: 1, gap: 5 }}>
					<Text accessibilityRole="header" style={[ui.heading, { color: c.text }]}>{league.name}</Text>
					<Text style={[ui.meta, { color: c.muted }]}>
						{league.sport?.name ? league.sport.name + ' · ' : ''}{role[0].toUpperCase() + role.slice(1)}
					</Text>
				</View>
				{canManageLeague(league) && (
					<Pressable style={{alignItems: 'center', justifyContent: 'center', minHeight: 48, paddingHorizontal: 4}} accessibilityRole="button" accessibilityLabel={'Manage ' + league.name}
						onPress={() => navigation.navigate('LeagueEditor', { leagueId: league.id })}>
						<Settings2 color={c.action} size={20} />
						<Text style={[ui.meta, {color: c.action, fontWeight: '700'}]}>Settings</Text>
					</Pressable>
				)}
			</View>
			<View style={{ borderColor: c.line, borderTopWidth: 1, flexDirection: 'row', flexWrap: 'wrap', padding: 4 }}>
				<Pressable accessibilityRole="button" accessibilityLabel={league.name + ' schedule'}
					style={[ui.row, { flexGrow: 1, justifyContent: 'center', minHeight: 48, padding: 8, gap: 7 }]}
					onPress={() => navigation.getParent<DrawerNavigationProp<DrawerParamList>>().navigate('HomeScreen', { leagueId: league.id })}>
					<CalendarDays color={c.action} size={18} />
					<Text style={[ui.body, { color: c.action, fontWeight: '700', flexShrink: 1 }]}>Schedule</Text>
				</Pressable>
				<Pressable accessibilityRole="button" accessibilityLabel={league.name + ' teams'}
					style={[ui.row, { flexGrow: 1, justifyContent: 'center', minHeight: 48, padding: 8, gap: 7 }]}
					onPress={() => navigation.navigate('Teams', { leagueId: league.id })}>
					<Users color={c.action} size={18} />
					<Text style={[ui.body, { color: c.action, fontWeight: '700', flexShrink: 1 }]}>Teams</Text>
				</Pressable>
			</View>
		</View>
	);
}

export default function MyLeagues({ navigation }: Props) {
	const c = usePalette();
	const dispatch = useAppDispatch();
	const { leagues, error, loading } = useAppSelector(s => s.leagues);
	const refresh = () => dispatch(fetchMyLeagues());
	return (
		<SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
			<StatusBar style="auto" />
			<View style={[ui.wrap, { paddingLeft: 18, paddingRight: 6, paddingVertical: 4, justifyContent: 'space-between' }]}>
				<Brand />
				<Pressable style={ui.icon} accessibilityRole="button" accessibilityLabel="Open menu"
					onPress={() => navigation.getParent<DrawerNavigationProp<DrawerParamList>>().openDrawer()}>
					<Menu color={c.text} />
				</Pressable>
			</View>
			<FlatList contentContainerStyle={[ui.page, { gap: 16 }]} data={leagues ?? []}
				keyExtractor={item => item.id} refreshing={loading && !!leagues} onRefresh={refresh}
				renderItem={({ item }) => <LeagueCard league={item} navigation={navigation} />}
				ListHeaderComponent={<View style={{ gap: 20 }}>
					<Text accessibilityRole="header" style={[ui.title, { color: c.text, fontSize: 30 }]}>My leagues</Text>
					<View style={[ui.wrap, { gap: 10 }]}>
						<View style={{ flexGrow: 1, flexBasis: 150 }}>
							<Action title="Join with code" icon={<Ticket size={19} color={c.label} />}
								onPress={() => navigation.navigate('Join Leagues')} />
						</View>
						<View style={{ flexGrow: 1, flexBasis: 132 }}>
							<Action title="Create league" subtle disabled={!leagues} onPress={() => navigation.navigate('LeagueEditor')} />
						</View>
					</View>
					{!!error && <View style={{ gap: 8 }}>
						<Text accessibilityRole="alert" style={[ui.body, { color: c.error }]}>{error}</Text>
						<Action subtle title="Refresh leagues" onPress={refresh} disabled={loading} />
					</View>}
				</View>}
				ListEmptyComponent={error ? undefined : loading || !leagues ? <ActivityIndicator color={c.action} /> :
					<View style={{ padding: 24, borderRadius: 18, backgroundColor: c.surface, gap: 12 }}>
						<Trophy color={c.action} size={36} />
						<Text style={[ui.heading, { color: c.text }]}>No leagues yet</Text>
						<Text style={[ui.body, { color: c.muted }]}>Join with an invite code from your organizer or create a league to start scheduling games.</Text>
					</View>} />
		</SafeAreaView>
	);
}

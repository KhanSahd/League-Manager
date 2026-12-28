import { useState } from 'react';
import PlayerRegistration from '../../screens/teams/PlayerRegistration';
import AppearancePicker from './AppearancePicker';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { DrawerContentComponentProps } from '@react-navigation/drawer';
import { ChevronRight, House, LogOut, Trophy, X } from 'lucide-react-native';
import { useAppDispatch, useAppSelector } from '../../redux/hooks';
import { logout } from '../../redux/slices/AuthSlice';
import { ui, usePalette } from '../../schedule/controls';
import { Brand } from '../../ui/Brand';
import { LeagueMark } from '../../screens/leagues/LeagueMark';

export default function CustomDrawerContent({ state, navigation }: DrawerContentComponentProps) {
	const dispatch = useAppDispatch();
	const user = useAppSelector(s => s.auth.user);
	const leagues = useAppSelector(s => s.leagues.leagues);
	const c = usePalette();
	const [applying,apply]=useState(false);
	const active = state.routes[state.index].name;
	const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ');
	const links = [
		{ route: 'HomeScreen', label: 'Home', Icon: House, open: () => { if (active !== 'HomeScreen') navigation.navigate('HomeScreen'); } },
		{ route: 'LeaguesScreen', label: 'Leagues', Icon: Trophy,
			open: () => navigation.navigate('LeaguesScreen', { screen: 'MyLeagues', pop: true }) },
	];
	return (
		<SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
			<ScrollView contentContainerStyle={{ flexGrow: 1, padding: 16, gap: 24 }}>
				<View style={[ui.wrap, { justifyContent: 'space-between' }]}>
					<Brand />
					<Pressable style={ui.icon} accessibilityLabel="Close menu" accessibilityRole="button"
						onPress={() => navigation.closeDrawer()}><X color={c.text} /></Pressable>
				</View>
				<View style={{ gap: 6 }}>
					{links.map(({ route, label, Icon, open }) => {
						const selected = route === active;
						return (
							<Pressable key={route} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => { navigation.closeDrawer(); open(); }}
								style={[ui.row, { backgroundColor: selected ? '#151F2F' : c.canvas, minHeight: 54, padding: 14, borderRadius: 14 }]}>
								<Icon size={22} color={selected ? '#FFAD85' : c.muted} />
								<Text style={[ui.body, { color: selected ? '#FFFFFF' : c.text, fontWeight: '700', flex: 1 }]}>{label}</Text>
							</Pressable>
						);
					})}
				</View>
				<Pressable accessibilityRole="button" style={[ui.row,{minHeight:48,paddingHorizontal:14}]} onPress={()=>apply(true)}>
					<Text style={[ui.body,{color:c.action,flex:1,fontWeight:'700'}]}>Player registration</Text>
					<ChevronRight size={18} color={c.action}/>
				</Pressable>
				{!!leagues?.length && <View style={{ gap: 6 }}>
					<Text accessibilityRole="header" style={[ui.kicker, { color: c.muted, margin: 8 }]}>LEAGUE SCHEDULES</Text>
					{leagues.map(league => (
						<Pressable key={league.id} accessibilityRole="button" accessibilityLabel={league.name + ' schedule'}
							onPress={() => {
								navigation.closeDrawer();
								navigation.navigate('HomeScreen', { leagueId: league.id });
							}}
							style={[ui.row, { padding: 8, minHeight: 56 }]}>
							<LeagueMark league={league} small />
							<Text style={[ui.body, { flex: 1, color: c.text, fontWeight: '600' }]}>{league.name}</Text>
							<ChevronRight color={c.muted} size={18} />
						</Pressable>
					))}
				</View>}
				<AppearancePicker />
				<View style={{ marginTop: 'auto', paddingTop: 18, borderTopWidth: 1, borderColor: c.line, gap: 8 }}>
					<View style={[ui.row, { paddingHorizontal: 6 }]}>
						<View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.action, alignItems: 'center', justifyContent: 'center' }}>
							<Text maxFontSizeMultiplier={1.2} style={[ui.body, { color: c.label, fontWeight: '800' }]}>
								{((user?.firstName?.[0] ?? '') + (user?.lastName?.[0] ?? '')).toUpperCase()}
							</Text>
						</View>
						<View style={{ flex: 1, gap: 3 }}>
							<Text style={[ui.body, { color: c.text, fontWeight: '700' }]}>{name}</Text>
							<Text style={[ui.meta, { color: c.muted }]}>{user?.email}</Text>
						</View>
					</View>
					<Pressable accessibilityRole="button" onPress={() => dispatch(logout())}
						style={[ui.row, { paddingHorizontal: 10, minHeight: 48 }]}>
						<LogOut size={19} color={c.muted} /><Text style={[ui.body, { color: c.text }]}>Sign out</Text>
					</Pressable>
				</View>
			</ScrollView>
			{applying && user && <PlayerRegistration key={user.id} close={()=>apply(false)}/>}
		</SafeAreaView>
	);
}

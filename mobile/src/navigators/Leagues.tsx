import { createStackNavigator } from '@react-navigation/stack';
import type { LeaguesStackParamList } from '../../types';
import { usePalette } from '../schedule/controls';
import MyLeagues from '../screens/leagues/Myleagues';
import JoinLeague from '../screens/leagues/JoinLeague';
import LeagueEditor from '../screens/leagues/LeagueEditor';
import Teams from '../screens/Teams';
import Roster from '../screens/Roster';

const Stack = createStackNavigator<LeaguesStackParamList>();

export default function Leagues() {
	const c = usePalette();
	return (
		<Stack.Navigator screenOptions={{ headerStyle: { backgroundColor: c.canvas },
			headerTintColor: c.text, cardStyle: { backgroundColor: c.canvas }, headerShadowVisible: false }}>
			<Stack.Screen name="MyLeagues" component={MyLeagues} options={{ headerShown: false, title: 'Leagues' }} />
			<Stack.Screen name="Join Leagues" component={JoinLeague} options={{ headerShown: false }} />
			<Stack.Screen name="LeagueEditor" component={LeagueEditor} options={{ headerShown: false }} />
			<Stack.Screen name="Teams" component={Teams} options={{ headerShown: false }} />
			<Stack.Screen name="Roster" component={Roster} options={{ headerShown: false }} />
		</Stack.Navigator>
	);
}

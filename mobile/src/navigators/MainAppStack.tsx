import { useEffect } from 'react';
import { useWindowDimensions } from 'react-native';
import { createDrawerNavigator } from '@react-navigation/drawer';
import type { DrawerParamList } from '../../types';
import { fetchMyLeagues } from '../redux/slices/leaguesSlice';
import { useAppDispatch } from '../redux/hooks';
import { getSports } from '../redux/slices/SportsSlice';
import { usePalette } from '../schedule/controls';
import Home from '../screens/Home';
import Leagues from './Leagues';
import CustomDrawerContent from './CustomDrawer/CustomDrawerContent';

const Drawer = createDrawerNavigator<DrawerParamList>();

export default function MainAppStack() {
	const dispatch = useAppDispatch();
	const c = usePalette();
	const { width } = useWindowDimensions();

	useEffect(() => {
		dispatch(fetchMyLeagues());
		dispatch(getSports());
	}, [dispatch]);

	return (
		<Drawer.Navigator backBehavior="history" drawerContent={props => <CustomDrawerContent {...props} />}
			screenOptions={{
				headerShown: false, drawerPosition: 'right', drawerType: 'front',
				drawerStyle: { width: Math.min(360, width - 36), backgroundColor: c.canvas },
				overlayColor: 'rgba(5, 13, 25, 0.48)',
			}}>
			<Drawer.Screen name="HomeScreen" component={Home} />
			<Drawer.Screen name="LeaguesScreen" component={Leagues} options={{ popToTopOnBlur: true }} />
		</Drawer.Navigator>
	);
}

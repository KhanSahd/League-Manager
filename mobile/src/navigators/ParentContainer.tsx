import { usePush } from '../push/usePush';
import type { DrawerParamList } from '../../types';
import { restoreAppearance } from '../redux/slices/darkModeSlice';
import { Action, usePalette, useAppScheme } from '../schedule/controls';
import { useEffect } from 'react';
import { DarkTheme, DefaultTheme, NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { RootState } from '../redux/store';
import { View, Text, Appearance } from 'react-native';
import { bootstrapAuth, logout } from '../redux/slices/AuthSlice';
import { useAppDispatch, useAppSelector } from '../redux/hooks';
import MainAppStack from './MainAppStack';
import AuthStack from './AuthStack';
import { LoadingScreen } from '../screens/LoadingScreen';
import { PortalHost } from '@rn-primitives/portal';

const ParentContainer = () => {
	const navigation = useNavigationContainerRef<DrawerParamList>();
	const dispatch = useAppDispatch();
	const c = usePalette();
	const scheme = useAppScheme();
	const appearance = useAppSelector(s => s.darkMode);
	useEffect(() => {
		dispatch(restoreAppearance());
	}, [dispatch]);
	useEffect(() => {
		if (appearance.ready) Appearance.setColorScheme?.(appearance.preference === 'system' ? 'auto' : appearance.preference);
	}, [appearance.ready, appearance.preference]);
	const { user, ready, loading, error, signOutFailed } = useAppSelector((state: RootState) => state.auth);

	usePush(user?.id, navigation);
	useEffect(() => {
		dispatch(bootstrapAuth());
	}, [dispatch]);

	if (!ready || loading || !appearance.ready) {
		return <LoadingScreen />;
	}

	if (error) {
		return (
			<View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 16, backgroundColor: c.canvas }}>
				<Text accessibilityRole="alert" style={{ color: c.text, fontSize: 16 }}>{error}</Text>
				{!signOutFailed && <Action title="Try again" onPress={() => dispatch(bootstrapAuth())} />}
				<Action title="Sign out" onPress={() => dispatch(logout())} />
			</View>
		);
	}

	return (
		<NavigationContainer ref={navigation} theme={scheme === 'dark' ? DarkTheme : DefaultTheme}>
			{user ? <MainAppStack /> : <AuthStack />}
			<PortalHost />
		</NavigationContainer>
	);
};

export default ParentContainer;

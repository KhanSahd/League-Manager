import { usePush } from '../push/usePush';
import type { DrawerParamList } from '../../types';
import { restoreAppearance } from '../redux/slices/darkModeSlice';
import { Action, usePalette, useAppScheme } from '../schedule/controls';
import PlayerRegistration from '../screens/teams/PlayerRegistration';
import { useEffect, useState } from 'react';
import { DarkTheme, DefaultTheme, NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { RootState } from '../redux/store';
import { View, Text, Appearance, Linking } from 'react-native';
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

	const [signup,setSignup]=useState('');
	useEffect(()=>{
		let active=true;
		const receive=(url:string|null|undefined)=>{
			if (active && url?.startsWith('leaguemanager://signup/')) setSignup(url);
		};
		const subscription=Linking.addEventListener('url',event=>receive(event.url));
		Linking.getInitialURL().then(receive).catch(()=>{});
		return ()=>{ active=false; subscription.remove(); };
	},[]);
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
			{!!signup && user && <PlayerRegistration key={user.id+signup} initial={signup} close={()=>setSignup('')}/>}
			<PortalHost />
		</NavigationContainer>
	);
};

export default ParentContainer;

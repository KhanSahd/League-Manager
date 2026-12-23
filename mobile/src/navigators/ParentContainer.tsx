import { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { RootState } from '../redux/store';
import { View, Text, Button } from 'react-native';
import { bootstrapAuth, logout } from '../redux/slices/AuthSlice';
import { useAppDispatch, useAppSelector } from '../redux/hooks';
import MainAppStack from './MainAppStack';
import AuthStack from './AuthStack';
import { LoadingScreen } from '../screens/LoadingScreen';
import { PortalHost } from '@rn-primitives/portal';

const ParentContainer = () => {
	const dispatch = useAppDispatch();
	const { user, ready, loading, error, signOutFailed } = useAppSelector((state: RootState) => state.auth);

	useEffect(() => {
		dispatch(bootstrapAuth());
	}, [dispatch]);

	if (!ready || loading) {
		return <LoadingScreen />;
	}

	if (error) {
		return (
			<View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 16, backgroundColor: '#fff' }}>
				<Text accessibilityRole="alert" style={{ color: '#101828', fontSize: 16 }}>{error}</Text>
				{!signOutFailed && <Button title="Try again" onPress={() => dispatch(bootstrapAuth())} />}
				<Button title="Sign out" onPress={() => dispatch(logout())} />
			</View>
		);
	}

	return (
		<NavigationContainer>
			{user ? <MainAppStack /> : <AuthStack />}
			<PortalHost />
		</NavigationContainer>
	);
};

export default ParentContainer;

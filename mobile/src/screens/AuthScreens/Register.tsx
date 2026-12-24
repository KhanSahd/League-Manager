import { View, useWindowDimensions } from 'react-native';
import type { StackScreenProps } from '@react-navigation/stack';
import type { AuthResponse, AuthStackParamList } from '../../../types';
import { api } from '../../api/client';
import { completeLogin } from '../../redux/slices/AuthSlice';
import { useAppDispatch } from '../../redux/hooks';
import { Action } from '../../schedule/controls';
import { AuthLayout, Input, Link, useAuthForm } from './AuthLayout';
import { accountBody } from './fields';

export default function Register({ navigation }: StackScreenProps<AuthStackParamList, 'Register'>) {
	const dispatch = useAppDispatch();
	const { width, fontScale } = useWindowDimensions();
	const compact = width / fontScale < 360;
	const { field, busy, submit, feedback } = useAuthForm({
		firstName: '', lastName: '', email: '', password: '', confirm: '',
	}, async values => {
		const { token } = await api<AuthResponse>('/auth/register', {
			method: 'POST', body: JSON.stringify(accountBody(values)),
		});
		await dispatch(completeLogin(token));
	});

	return (
		<AuthLayout title="Create account" description="Join a league or start your own." back={navigation.goBack} busy={busy}>
			<View style={{ flexDirection: compact ? 'column' : 'row', gap: 16 }}>
				<View style={!compact && { flex: 1 }}><Input {...field('firstName', 'given-name', 'lastName')} /></View>
				<View style={!compact && { flex: 1 }}><Input {...field('lastName', 'family-name', 'email')} /></View>
			</View>
			<Input {...field('email', 'email', 'password')} />
			<Input {...field('password', 'new-password', 'confirm')} />
			<Input {...field('confirm', 'new-password')} />
			{feedback}
			<Action title={busy ? 'Creating account…' : 'Create account'} disabled={busy} onPress={submit} />
			<Link title="Already have an account? Sign in" disabled={busy} onPress={() => navigation.replace('Login')} />
		</AuthLayout>
	);
}

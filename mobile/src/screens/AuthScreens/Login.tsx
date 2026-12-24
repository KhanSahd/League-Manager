import type { StackScreenProps } from '@react-navigation/stack';
import type { AuthResponse, AuthStackParamList } from '../../../types';
import { api } from '../../api/client';
import { completeLogin } from '../../redux/slices/AuthSlice';
import { useAppDispatch } from '../../redux/hooks';
import { Action } from '../../schedule/controls';
import { AuthLayout, Input, Link, useAuthForm } from './AuthLayout';
import { accountBody } from './fields';

export default function Login({ navigation }: StackScreenProps<AuthStackParamList, 'Login'>) {
	const dispatch = useAppDispatch();
	const { field, busy, submit, feedback } = useAuthForm({ email: '', password: '' }, async values => {
		const { token } = await api<AuthResponse>('/auth/login', {
			method: 'POST', body: JSON.stringify(accountBody(values)),
		});
		await dispatch(completeLogin(token));
	});

	return (
		<AuthLayout title="Welcome back" description="Sign in to see your league schedule." back={navigation.goBack} busy={busy}>
			<Input {...field('email', 'username', 'password')} />
			<Input {...field('password', 'current-password')} />
			{feedback}
			<Action title={busy ? 'Signing in…' : 'Sign in'} disabled={busy} onPress={submit} />
			<Link title="Forgot password?" disabled={busy} onPress={() => navigation.navigate('Forgot-Password')} />
			<Action title="Create account" subtle disabled={busy} onPress={() => navigation.replace('Register')} />
		</AuthLayout>
	);
}

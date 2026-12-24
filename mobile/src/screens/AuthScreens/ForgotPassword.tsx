import { useState } from 'react';
import { View } from 'react-native';
import { MailCheck } from 'lucide-react-native';
import type { StackScreenProps } from '@react-navigation/stack';
import type { AuthStackParamList } from '../../../types';
import { api } from '../../api/client';
import { Action, usePalette } from '../../schedule/controls';
import { AuthLayout, Input, Link, useAuthForm } from './AuthLayout';

export default function ForgotPassword({ navigation }: StackScreenProps<AuthStackParamList, 'Forgot-Password'>) {
	const c = usePalette();
	const [sent, setSent] = useState(false);
	const { field, busy, submit, feedback } = useAuthForm({ email: '' }, async ({ email }) => {
		await api('/password-reset/forgot-password', {
			method: 'POST', body: JSON.stringify({ email: email.trim() }),
		});
		setSent(true);
	});

	if (sent) return (
		<AuthLayout title="Check your inbox" back={navigation.goBack} busy={false}
			description="If that email is registered, you’ll receive a password reset link. Check your spam folder too.">
			<View style={{ alignItems: 'center', padding: 24, backgroundColor: c.surface, borderRadius: 18 }}>
				<MailCheck color={c.action} size={54} strokeWidth={1.6} />
			</View>
			<Action title="Back to sign in" onPress={navigation.goBack} />
			<Link title="Use a different email" disabled={false} onPress={() => setSent(false)} />
		</AuthLayout>
	);

	return (
		<AuthLayout title="Forgot password?" description="Enter the email you use for LockTalk to request a reset link."
			back={navigation.goBack} busy={busy}>
			<Input {...field('email', 'email')} />
			{feedback}
			<Action title={busy ? 'Sending…' : 'Send reset link'} disabled={busy} onPress={submit} />
		</AuthLayout>
	);
}

import { type ReactNode, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View,
	type TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft } from 'lucide-react-native';
import { ui, usePalette } from '../../schedule/controls';

export function LeagueForm({ title, back, children, busy }: {
	title: string; back: () => void; children: ReactNode; busy: boolean;
}) {
	const c = usePalette();
	return (
		<SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
			<StatusBar style="auto" />
			<KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
				<View style={[ui.row, { padding: 8 }]}>
					<Pressable accessibilityRole="button" accessibilityLabel="Back" style={ui.icon} disabled={busy} onPress={back}>
						<ArrowLeft color={c.text} />
					</Pressable>
					<Text accessibilityRole="header" style={[ui.title, { color: c.text, flex: 1 }]}>{title}</Text>
				</View>
				<ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
					contentContainerStyle={[ui.page, { maxWidth: 520 }]}>
					{children}
				</ScrollView>
			</KeyboardAvoidingView>
		</SafeAreaView>
	);
}

export function LeagueInput({ label, ...props }: TextInputProps & { label: string }) {
	const c = usePalette();
	const [focused, setFocused] = useState(false);
	return (
		<View style={{ gap: 7 }}>
			<Text style={[ui.meta, { color: c.text, fontWeight: '700' }]}>{label}</Text>
			<TextInput autoCorrect={false} returnKeyType="done" {...props} accessibilityLabel={label}
				onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
				style={[ui.body, ui.input, { color: c.text, backgroundColor: c.surface, borderColor: focused ? c.action : c.line }]}
				placeholderTextColor={c.muted} />
		</View>
	);
}

export function useLeagueAction() {
	const c = usePalette();
	const [error, setError] = useState('');
	const [pending, setPending] = useState('');
	const lock = useRef(false);
	async function run(name: string, task: () => Promise<void>) {
		if (lock.current) return;
		lock.current = true;
		Keyboard.dismiss();
		setError('');
		setPending(name);
		try {
			await task();
		} catch (e) {
			setError(typeof e === 'string' ? e : e && typeof e === 'object' && 'message' in e && typeof e.message === 'string'
				? e.message : 'Couldn’t complete the request. Please try again.');
		} finally {
			lock.current = false;
			setPending('');
		}
	}
	const feedback = error ? <Text accessibilityRole="alert" style={[ui.body, { color: c.error }]}>{error}</Text> : null;
	return { run, pending, busy: !!pending, feedback, setError };
}

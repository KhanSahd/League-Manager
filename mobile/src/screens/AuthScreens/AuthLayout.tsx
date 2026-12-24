import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View,
	type TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react-native';
import { Brand } from '../../ui/Brand';
import { ui, usePalette } from '../../schedule/controls';
import { ApiError } from '../../api/client';
import { validate, type FieldName, type Errors } from './fields';

export function AuthLayout({ title, description, back, children, busy }: {
	title: string; description?: string; back: () => void; children: ReactNode; busy: boolean;
}) {
	const c = usePalette();
	return (
		<SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
			<StatusBar style="auto" />
			<KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
				<ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
					contentContainerStyle={[ui.page, { maxWidth: 480, paddingHorizontal: 24, paddingTop: 8, gap: 28 }]}>
					<View style={[ui.row, { marginLeft: -12, justifyContent: 'space-between', flexWrap: 'wrap' }]}>
						<Pressable accessibilityRole="button" accessibilityLabel="Back" style={ui.icon} disabled={busy} onPress={back}>
							<ArrowLeft color={c.text} size={24} />
						</Pressable>
						<Brand />
					</View>
					<View style={{ gap: 8 }}>
						<Text accessibilityRole="header" style={[ui.title, { color: c.text, fontSize: 34, letterSpacing: -1 }]}>
							{title}
						</Text>
						{description && <Text style={[ui.body, { color: c.muted, lineHeight: 23 }]}>{description}</Text>}
					</View>
					<View style={{ gap: 16 }}>{children}</View>
				</ScrollView>
			</KeyboardAvoidingView>
		</SafeAreaView>
	);
}

export function Link({ title, onPress, disabled }: { title: string; onPress: () => void; disabled: boolean }) {
	const c = usePalette();
	return (
		<Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
			style={{ minHeight: 48, justifyContent: 'center', alignItems: 'center' }}>
			<Text style={[ui.body, { color: c.action, fontWeight: '700', textAlign: 'center' }]}>{title}</Text>
		</Pressable>
	);
}

const labels = { email: 'Email', password: 'Password', confirm: 'Confirm password', firstName: 'First name', lastName: 'Last name' };

type InputProps = Pick<TextInputProps, 'autoComplete' | 'onSubmitEditing' | 'returnKeyType' | 'editable' | 'value' | 'onChangeText'>;

export function Input({ name, error, inputRef, ...props }: InputProps & {
	name: FieldName; error?: string; inputRef: (node: ComponentRef<typeof TextInput> | null) => void;
}) {
	const c = usePalette();
	const [focused, setFocused] = useState(false);
	const [visible, setVisible] = useState(false);
	const secret = name === 'password' || name === 'confirm';
	const label = labels[name];
	const Toggle = visible ? EyeOff : Eye;
	return (
		<View style={{ gap: 6 }}>
			<Text style={[ui.meta, { color: c.text, fontWeight: '700' }]}>{label}</Text>
			<View style={[ui.row, ui.input, { paddingVertical: 0, paddingRight: secret ? 2 : 14,
				borderColor: error ? c.error : focused ? c.action : c.line, backgroundColor: c.surface }]}>
				<TextInput {...props} ref={inputRef} accessibilityLabel={label} accessibilityHint={error}
					onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
					keyboardType={name === 'email' ? 'email-address' : 'default'} autoCorrect={false}
					autoCapitalize={secret || name === 'email' ? 'none' : 'words'}
					secureTextEntry={secret && !visible} placeholder={name === 'email' ? 'you@example.com' : undefined}
					placeholderTextColor={c.muted} selectionColor={c.action}
					submitBehavior={props.returnKeyType === 'next' ? 'submit' : 'blurAndSubmit'}
					style={[ui.body, { flex: 1, minWidth: 0, color: c.text, paddingHorizontal: 0, paddingVertical: 13 }]} />
				{secret && <Pressable accessibilityRole="button" style={ui.icon} disabled={!props.editable}
					accessibilityLabel={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()}
					onPress={() => setVisible(value => !value)}>
					<Toggle size={21} color={c.muted} />
				</Pressable>}
			</View>
			{error && <Text accessibilityRole="alert" style={[ui.meta, { color: c.error }]}>{error}</Text>}
		</View>
	);
}

export function useAuthForm<T extends { email: string }>(initial: T, send: (values: T) => Promise<void>) {
	const c = usePalette();
	const [values, setValues] = useState(initial);
	const [errors, setErrors] = useState<Errors>({});
	const [message, setMessage] = useState('');
	const [busy, setBusy] = useState(false);
	const pending = useRef(false);
	const inputs = useRef<Partial<Record<FieldName, ComponentRef<typeof TextInput> | null>>>({});

	async function submit() {
		if (pending.current) return;
		const problems = validate(values);
		setErrors(problems);
		setMessage('');
		const first = Object.keys(problems)[0] as FieldName | undefined;
		if (first) {
			inputs.current[first]?.focus();
			return;
		}
		Keyboard.dismiss();
		pending.current = true;
		setBusy(true);
		try {
			await send(values);
		} catch (error) {
			setMessage(error instanceof ApiError && error.status === 401 ? 'Check your email and password and try again.'
				: error instanceof ApiError && error.status < 500 ? error.message
				: 'Couldn’t complete your request. Check your connection and try again.');
		} finally {
			pending.current = false;
			setBusy(false);
		}
	}

	type Name = keyof T & FieldName;
	function field(name: Name, autoComplete: TextInputProps['autoComplete'], next?: Name) {
		return {
			name, autoComplete, editable: !busy, value: String(values[name]), error: errors[name],
			inputRef: (node: ComponentRef<typeof TextInput> | null) => { inputs.current[name] = node; },
			returnKeyType: next ? 'next' as const : 'done' as const,
			onSubmitEditing: next ? () => inputs.current[next]?.focus() : submit,
			onChangeText: (value: string) => {
				setValues(old => ({ ...old, [name]: value }));
				setErrors(old => ({ ...old, [name]: undefined, ...(name === 'password' && { confirm: undefined }) }));
				setMessage('');
			},
		};
	}

	const feedback = message ? <Text accessibilityRole="alert" style={[ui.body, { color: c.error }]}>{message}</Text> : null;
	return { field, submit, busy, feedback };
}

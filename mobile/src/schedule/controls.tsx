import { useState, type ReactNode } from 'react';
import { View, Text, Pressable, ScrollView, TextInput, useColorScheme, StyleSheet } from 'react-native';
import { Check, ChevronDown, X } from 'lucide-react-native';

const tokens = {
	light: { canvas: '#F6F7F9', surface: '#FFFFFF', text: '#101828', muted: '#475467', action: '#B83208',
		label: '#FFFFFF', line: '#D7DDE5', error: '#AF2020' },
	dark: { canvas: '#0B1017', surface: '#151D28', text: '#F5F7FA', muted: '#B7C3D4', action: '#FF885C',
		label: '#101828', line: '#394455', error: '#FFA7A7' },
};

export function usePalette() {
	return tokens[useColorScheme() === 'dark' ? 'dark' : 'light'];
}

export const ui = StyleSheet.create({
	row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
	wrap: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
	page: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: 16, gap: 20 },
	title: { fontWeight: '800', fontSize: 24, letterSpacing: -0.7 },
	heading: { fontWeight: '700', fontSize: 20, letterSpacing: -0.4 },
	body: { fontSize: 16, fontWeight: '500' },
	meta: { fontSize: 14, fontWeight: '500' },
	kicker: { fontSize: 12, fontWeight: '800', letterSpacing: 1.5 },
	input: { borderWidth: 1, borderRadius: 12, minHeight: 52, paddingHorizontal: 14, paddingVertical: 12 },
	icon: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});

export function Action({ title, onPress, disabled, icon, subtle }: {
	title: string; onPress: () => void; disabled?: boolean; icon?: ReactNode; subtle?: boolean;
}) {
	const c = usePalette();
	return (
		<Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
			onPress={onPress} style={({ pressed }) => [ui.row, {
				justifyContent: 'center', minHeight: 48, paddingHorizontal: 14, paddingVertical: 12,
				borderRadius: 12, opacity: disabled ? 0.6 : pressed ? 0.78 : 1,
				backgroundColor: subtle ? c.surface : c.action,
			}]}>
			{icon}
			<Text style={[ui.body, { flexShrink: 1, fontWeight: '700', color: subtle ? c.action : c.label }]}>
				{title}
			</Text>
		</Pressable>
	);
}

export function Field({ title, value, onPress, icon }: {
	title: string; value?: string; onPress: () => void; icon?: ReactNode;
}) {
	const c = usePalette();
	return (
		<Pressable accessibilityRole="button" onPress={onPress} style={{ gap: 7, minWidth: 124, flexGrow: 1 }}>
			<Text style={[ui.meta, { color: c.muted }]}>{title}</Text>
			<View style={[ui.row, ui.input, { backgroundColor: c.surface, borderColor: c.line }]}>
				{icon}
				<Text style={[ui.body, { flex: 1, color: value ? c.text : c.muted }]}>{value || 'Select team'}</Text>
				<ChevronDown size={16} color={c.muted} />
			</View>
		</Pressable>
	);
}

export type Option = { id: string; name: string };
export function Choices({ title, options, selected, choose, close }: {
	title: string; options: Option[]; selected?: string; choose: (id: string) => void; close: () => void;
}) {
	const [query, setQuery] = useState('');
	const c = usePalette();
	const term = query.trim().replace(/_/g, ' ').toLowerCase();
	const matches = options.filter(item => item.name.toLowerCase().includes(term));
	return (
		<View style={{ flex: 1, backgroundColor: c.canvas }}>
			<View style={[ui.row, { paddingLeft: 16, paddingRight: 6, paddingVertical: 8 }]}>
				<Text accessibilityRole="header" style={[ui.title, { color: c.text, flex: 1 }]}>{title}</Text>
				<Pressable accessibilityRole="button" accessibilityLabel="Close choices" style={ui.icon} onPress={close}>
					<X color={c.text} />
				</Pressable>
			</View>
			{options.length > 7 && <TextInput accessibilityLabel={'Search ' + title} placeholder="Search"
				placeholderTextColor={c.muted} value={query} onChangeText={setQuery} autoCorrect={false}
				style={[ui.body, ui.input, { color: c.text, borderColor: c.line, marginHorizontal: 16 }]} />}
			<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16 }}>
				{matches.length === 0 && <Text style={{ color: c.muted }}>No matches</Text>}
				{matches.map(item => (
					<Pressable key={item.id} onPress={() => choose(item.id)} accessibilityRole="button"
						accessibilityState={{ selected: selected === item.id }}
						style={[ui.row, { minHeight: 54, borderBottomWidth: 1, borderColor: c.line, paddingVertical: 12 }]}>
						<Text style={[ui.body, { color: c.text, flex: 1 }]}>{item.name}</Text>
						{selected === item.id && <Check color={c.action} />}
					</Pressable>
				))}
			</ScrollView>
		</View>
	);
}

import { type ReactNode, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, Search, X } from 'lucide-react-native';
import { Action, ui, usePalette } from '../../schedule/controls';
import { Ball } from '../../schedule/Matchups';
import { LeagueForm } from '../leagues/LeagueForm';

type DirectoryProps<T> = {
	title: string; back: () => void; header: ReactNode; data: T[] | null; loading: boolean;
	error?: string | null; refresh: () => void; empty: string; search: string;
	keyOf: (item: T) => string; textOf: (item: T) => string; row: (item: T) => ReactNode;
	footer?: ReactNode; locked?: boolean;
};

export function Directory<T>({ title, back, header, data, loading, error, refresh, empty, search,
	keyOf, textOf, row, footer, locked }: DirectoryProps<T>) {
	const c = usePalette();
	const [query, setQuery] = useState('');
	const term = query.trim().toLowerCase();
	const items = (data ?? []).filter(item => textOf(item).toLowerCase().includes(term));
	return (
		<SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
			<StatusBar style="auto" />
			<View style={[ui.row, { padding: 8 }]}>
				<Pressable accessibilityRole="button" accessibilityLabel="Back" style={ui.icon} onPress={back}>
					<ArrowLeft color={c.text} />
				</Pressable>
				<Text accessibilityRole="header" style={[ui.title, { color: c.text, flex: 1 }]}>{title}</Text>
			</View>
			<FlatList data={items} keyExtractor={keyOf} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
				contentContainerStyle={[ui.page, { paddingTop: 4, gap: 10 }]} refreshing={loading && !!data}
				onRefresh={locked ? undefined : refresh} renderItem={({ item }) => <>{row(item)}</>}
				ListHeaderComponent={<View style={{ gap: 16, marginBottom: 6 }}>
					{header}
					{!!error && <View style={{ gap: 8 }}>
						<Text accessibilityRole="alert" style={[ui.body, { color: c.error }]}>{error}</Text>
						<Action title="Try again" subtle onPress={refresh} disabled={loading} />
					</View>}
					{data && (data.length > 6 || !!query) && (
						<View style={[ui.row, ui.input, { backgroundColor: c.surface, borderColor: c.line, paddingVertical: 0 }]}>
							<Search size={19} color={c.muted} />
							<TextInput accessibilityLabel={search} placeholder={search} placeholderTextColor={c.muted}
								autoCorrect={false} value={query} onChangeText={setQuery} returnKeyType="search"
								style={[ui.body, { color: c.text, flex: 1, paddingVertical: 12 }]} />
							{!!query && <Pressable accessibilityRole="button" accessibilityLabel="Clear search"
								style={ui.icon} onPress={() => setQuery('')}><X color={c.muted} size={20} /></Pressable>}
						</View>
					)}
				</View>}
				ListEmptyComponent={error ? undefined : !data ? <ActivityIndicator accessibilityLabel="Loading" color={c.action} /> :
					<View style={{ padding: 24, backgroundColor: c.surface, borderRadius: 16 }}>
						<Text style={[ui.body, { color: c.muted }]}>{term ? 'No matches. Try another search.' : empty}</Text>
					</View>} />
			{footer}
		</SafeAreaView>
	);
}

export function Banner({ label, title, children }: { label: string; title: string; children: ReactNode }) {
	return (
		<View style={{ borderRadius: 18, backgroundColor: '#151F2F', overflow: 'hidden', padding: 20, gap: 8 }}>
			<View pointerEvents="none" style={{ position: 'absolute', top: -38, right: -44, opacity: 0.09 }}>
				<Ball size={198} color="#97BBEE" />
			</View>
			<Text style={[ui.kicker, { color: '#FFAD85' }]}>{label}</Text>
			<Text accessibilityRole="header" style={[ui.title, { color: '#FFFFFF', fontSize: 28 }]}>{title}</Text>
			{children}
		</View>
	);
}

export function FormModal({ title, close, busy, children }: {
	title: string; close: () => void; busy: boolean; children: ReactNode;
}) {
	return (
		<Modal visible animationType="slide" onRequestClose={() => { if (!busy) close(); }}>
			<LeagueForm title={title} back={close} busy={busy}>{children}</LeagueForm>
		</Modal>
	);
}

import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { ChevronRight, MapPin } from 'lucide-react-native';
import type { Game } from '../api/games';
import { ui, usePalette } from './controls';
import { formatDay, formatTime } from './time';

export function Ball({ size, color }: { size: number; color: string }) {
	return (
		<Svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke={color} strokeWidth={3}>
			<Circle cx={24} cy={24} r={21} />
			<Path d="M5 33L43 15M15 5L33 43M4 17Q20 17 19 44M29 4Q28 31 44 31" />
		</Svg>
	);
}

// Stable placeholder marks until teams can supply their own branding.
export function TeamMark({ id, name }: { id: string; name: string }) {
	const colors = ['#2468B7', '#C3411D', '#137264', '#794BBC', '#AA365C'];
	const index = Array.from(id).reduce((n, char) => n + char.charCodeAt(0), 0) % colors.length;
	const initials = name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase();
	return (
		<View style={{ width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
			backgroundColor: colors[index], borderColor: '#FFFFFF42', borderWidth: 1 }}>
			<Text maxFontSizeMultiplier={1.15} style={{ fontSize: 19, fontWeight: '900', fontStyle: 'italic', color: 'white' }}>
				{initials}
			</Text>
		</View>
	);
}

export function summary(game: Game) {
	const date = new Date(game.startsAt);
	return game.homeTeamName + ' vs ' + game.awayTeamName + ', ' + formatDay(date, game.timeZone)
		+ ' at ' + formatTime(date, game.timeZone) + ', ' + game.timeZone.replace(/_/g, ' ') + ', ' + game.venue;
}

export function Matchup({ game, open }: { game: Game; open?: () => void }) {
	const start = new Date(game.startsAt);
	const { width, fontScale } = useWindowDimensions();
	const narrow = width / fontScale < 360;
	return (
		<Pressable accessibilityRole={open ? 'button' : undefined} accessible accessibilityLabel={summary(game)}
			disabled={!open} onPress={open}
			style={({ pressed }) => ({ padding: 20, overflow: 'hidden', borderRadius: 18, gap: 20,
				backgroundColor: '#151F2F', opacity: pressed ? 0.9 : 1 })}>
			<View pointerEvents="none" style={{ position: 'absolute', right: -76, top: -28, opacity: 0.09 }}>
				<Ball size={266} color="#97BBEE" />
			</View>
			<View style={[ui.wrap, { justifyContent: 'space-between' }]}>
				<Text style={[ui.kicker, { color: '#FF956E' }]}>{open ? 'NEXT GAME' : 'SCHEDULED'}</Text>
				<Text style={[ui.meta, { color: '#E2E9F2' }]}>{formatDay(start, game.timeZone)}</Text>
			</View>
			<View style={{ gap: 12 }}>
				{[game.homeTeamName, game.awayTeamName].map((name, index) => (
					<View key={index} style={ui.row}>
						<TeamMark name={name} id={index ? game.awayTeamId : game.homeTeamId} />
						<Text style={[ui.title, { color: 'white', flex: 1, fontSize: narrow ? 23 : 28 }]}>{name}</Text>
					</View>
				))}
			</View>
			<View style={[ui.wrap, { borderTopColor: '#FFFFFF36', borderTopWidth: 1, paddingTop: 16, justifyContent: 'space-between' }]}>
				<View style={{ gap: 3 }}>
					<Text style={[ui.heading, { color: 'white', fontVariant: ['tabular-nums'] }]}>{formatTime(start, game.timeZone)}</Text>
					<Text style={[ui.meta, { color: '#C0CCDC' }]}>{game.timeZone.replace(/_/g, ' ')}</Text>
				</View>
				<View style={[ui.row, { flexGrow: 1, flexBasis: 108, gap: 5 }]}>
					<MapPin size={16} color="#FF956E" />
					<Text style={[ui.meta, { flex: 1, color: 'white' }]}>{game.venue}</Text>
					{open && <ChevronRight color="#C0CCDC" size={18} />}
				</View>
			</View>
		</Pressable>
	);
}

export function FixtureRow({ game, open }: { game: Game; open: () => void }) {
	const c = usePalette();
	const start = new Date(game.startsAt);
	const { fontScale } = useWindowDimensions();
	return (
		<Pressable accessibilityRole="button" accessibilityLabel={summary(game)} onPress={open}
			style={({ pressed }) => [ui.row, { borderTopWidth: 1, borderColor: c.line, paddingVertical: 16,
				opacity: pressed ? 0.6 : 1, alignItems: 'flex-start', flexDirection: fontScale > 1.35 ? 'column' : 'row' }]}>
			<View style={{ gap: 4, minWidth: 100 }}>
				<Text style={[ui.meta, { fontWeight: '700', color: c.text }]}>{formatDay(start, game.timeZone)}</Text>
				<Text style={[ui.meta, { color: c.muted, fontVariant: ['tabular-nums'] }]}>{formatTime(start, game.timeZone)}</Text>
			</View>
			<View style={[ui.row, { flexGrow: 1, flexShrink: 1, alignSelf: 'stretch' }]}>
				<View style={{ flex: 1, gap: 4 }}>
					<Text style={[ui.body, { color: c.text, fontWeight: '700' }]}>
						{game.homeTeamName} <Text style={{ color: c.muted, fontWeight: '400' }}>vs</Text> {game.awayTeamName}
					</Text>
					<Text style={[ui.meta, { color: c.muted }]}>{game.venue}</Text>
				</View>
				<ChevronRight color={c.muted} size={18} />
			</View>
		</Pressable>
	);
}

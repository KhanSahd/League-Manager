import { useState, type ReactNode } from 'react';
import { Text, TextInput, View } from 'react-native';
import type { Game } from '../api/games';
import { validateScore } from '../api/games';
import { LeagueForm, LeagueInput } from '../screens/leagues/LeagueForm';
import { Action, ui, usePalette } from './controls';
import { TeamMark } from './Matchups';
import { formatDay, formatTime } from './time';

type Props = {
	game: Game; busy: boolean; feedback: ReactNode; conflict: boolean;
	back: () => void; reload: () => void; clearError: () => void;
	submit: (home: string, away: string, reason: string) => void;
};

export default function ResultForm({ game, busy, feedback, conflict, back, reload, clearError, submit }: Props) {
	const c = usePalette();
	const correcting = game.status === 'FINAL';
	const [home, setHome] = useState(String(game.homeScore ?? ''));
	const [away, setAway] = useState(String(game.awayScore ?? ''));
	const [reason, setReason] = useState('');
	const [attempted, setAttempted] = useState(false);
	const problem = validateScore(game, home, away, reason);
	const start = new Date(game.startsAt);
	const locked = busy || conflict;

	function score(label: string, id: string, name: string, value: string, set: (v: string) => void) {
		return (
			<View style={[ui.wrap, { paddingVertical: 12 }]}>
				<TeamMark id={id} name={name} />
				<View style={{ flexGrow: 1, flexBasis: 80, gap: 4 }}>
					<Text style={[ui.kicker, { color: '#FFAD85' }]}>{label}</Text>
					<Text style={[ui.heading, { color: '#FFFFFF' }]}>{name}</Text>
				</View>
				<TextInput accessibilityLabel={name + ' score'} value={value} editable={!locked} keyboardType="number-pad"
					placeholder="–" placeholderTextColor="#ADBFD6" selectTextOnFocus
					onChangeText={v => { set(v); clearError(); }}
					style={{ minWidth: 80, maxWidth: '100%', minHeight: 60, padding: 8, color: '#FFFFFF', fontSize: 28,
						fontWeight: '800', fontVariant: ['tabular-nums'], textAlign: 'center', borderWidth: 1,
						backgroundColor: '#24344C', borderColor: '#8296B3', borderRadius: 12 }} />
			</View>
		);
	}

	return (
		<LeagueForm title={correcting ? 'Correct result' : 'Enter result'} busy={busy} back={back}>
			<Text style={[ui.body, { color: c.muted }]}>
				{formatDay(start, game.timeZone)} · {formatTime(start, game.timeZone)} · {game.venue}
			</Text>
			<View style={{ paddingHorizontal: 16, paddingVertical: 6, borderRadius: 18, backgroundColor: '#151F2F' }}>
				{score('HOME', game.homeTeamId, game.homeTeamName, home, setHome)}
				<View style={{ height: 1, backgroundColor: '#40516A' }} />
				{score('AWAY', game.awayTeamId, game.awayTeamName, away, setAway)}
			</View>
			{correcting && <>
				<Text style={[ui.body, { color: c.muted }]}>Published score · {game.homeScore} – {game.awayScore}</Text>
				<LeagueInput label="Reason for correction" value={reason} editable={!locked} maxLength={255}
					placeholder="What changed?" onChangeText={v => { setReason(v); clearError(); }} />
			</>}
			<Text style={[ui.body, { color: c.muted, lineHeight: 23 }]}>
				{correcting ? 'Members can see the reason and previous scores. Standings will update automatically.'
					: 'Publishing locks the matchup and updates the standings. You can correct the score later.'}
			</Text>
			{attempted && problem && <Text accessibilityRole="alert" style={[ui.body, { color: c.error }]}>{problem}</Text>}
			{feedback}
			{conflict ? <Action title="Refresh schedule" onPress={reload} /> :
				<Action title={busy ? 'Saving…' : correcting ? 'Publish correction' : 'Publish final score'} disabled={busy}
					onPress={() => { setAttempted(true); if (!problem) submit(home, away, reason); }} />}
		</LeagueForm>
	);
}

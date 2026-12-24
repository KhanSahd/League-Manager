import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CalendarClock, History, TriangleAlert } from 'lucide-react-native';
import type { League } from '../../types';
import { ApiError } from '../api/client';
import { cancelGame, gameHistory, postResult, type Game, type GameChange } from '../api/games';
import { canManageLeague } from '../permissions';
import { LeagueForm, LeagueInput, useLeagueAction } from '../screens/leagues/LeagueForm';
import { Action, ui, usePalette } from './controls';
import { Matchup } from './Matchups';
import { formatDay, formatTime } from './time';
import ResultForm from './ResultForm';
import ScheduleGame from './ScheduleGame';

type Props = {
	league: League; season?: string; game: Game; now: number;
	close: () => void; reload: () => void; saved: (game: Game) => void;
};

function HistoryList({ game }: { game: Game }) {
	const c = usePalette();
	const [rows, setRows] = useState<GameChange[]>();
	const [failed, setFailed] = useState(false);
	const [attempt, setAttempt] = useState(0);
	useEffect(() => {
		let current = true;
		gameHistory(game).then(items => { if (current) setRows(items); })
			.catch(() => { if (current) setFailed(true); });
		return () => { current = false; };
	}, [game, attempt]);
	if (failed) return <Action subtle title="Retry loading history" onPress={() => { setFailed(false); setAttempt(n => n + 1); }} />;
	if (!rows) return <ActivityIndicator accessibilityLabel="Loading history" color={c.action} />;
	return <>
		{rows.map(({ previous, changedAt }) => {
			const date = new Date(previous.startsAt);
			return (
				<View key={previous.revision} style={{ borderTopColor: c.line, borderTopWidth: 1, gap: 6, paddingTop: 14 }}>
					<Text style={[ui.meta, { color: c.muted }]}>Before {new Date(changedAt).toLocaleString()}</Text>
					<Text style={[ui.body, { color: c.text, fontWeight: '700' }]}>{previous.homeTeamName} {previous.status === 'FINAL' ? previous.homeScore + ' – ' + previous.awayScore : 'vs'} {previous.awayTeamName}</Text>
					<Text style={[ui.body, { color: c.text }]}>
						{formatDay(date, previous.timeZone)}, {date.toLocaleDateString('en-US', { year: 'numeric', timeZone: previous.timeZone })} · {formatTime(date, previous.timeZone)} · {previous.timeZone}
					</Text>
					{!!previous.correctionReason && <Text style={[ui.body, { color: c.muted }]}>{previous.correctionReason}</Text>}
					<Text style={[ui.body, { color: c.muted }]}>{previous.venue}</Text>
				</View>
			);
		})}
	</>;
}

export default function GameDetails({ league, season, game, now, close, saved, reload }: Props) {
	const c = usePalette();
	const editBack = useRef<(() => void) | null>(null);
	const [view, setView] = useState<'edit' | 'cancel' | 'result' | 'history'>();
	const [editingRevision, setEditingRevision] = useState<number>();
	function begin(action: 'edit' | 'cancel' | 'result') {
		setEditingRevision(game.revision);
		setView(action);
	}
	const stale = (view === 'edit' || view === 'cancel' || view === 'result') && editingRevision !== game.revision;
	const [reason, setReason] = useState('');
	const [conflict, setConflict] = useState(false);
	const { run, busy, feedback, setError } = useLeagueAction();
	const cancelled = game.status === 'CANCELLED';
	const final = game.status === 'FINAL';
	const manage = canManageLeague(league) && game.status === 'SCHEDULED';
	const canScore = canManageLeague(league) && (final || (manage && Date.parse(game.startsAt) <= now));
	const back = () => {
		if (busy) return;
		if (!view) return close();
		setView(undefined);
		setError('');
		setConflict(false);
		setReason('');
	};

	function result(home: string, away: string, note: string) {
		if (!canScore || conflict) return;
		return run('result', async () => {
			try {
				saved(await postResult(game, home, away, note));
			} catch (e) {
				if (e instanceof ApiError && e.status === 409) setConflict(true);
				throw e;
			}
		});
	}

	function cancel() {
		if (!manage || conflict) return;
		if (!reason.trim()) return setError('Enter a reason for the players.');
		return run('cancel', async () => {
			try {
				saved(await cancelGame(game, reason));
			} catch (e) {
				if (e instanceof ApiError && e.status === 409) setConflict(true);
				throw e;
			}
		});
	}

	return (
		<Modal visible onRequestClose={() => editBack.current ? editBack.current() : back()}>
			{stale ? (
				<LeagueForm title="Game changed" busy={false} back={back}>
					<Text style={[ui.body, { color: c.text }]}>The schedule changed while this form was open. Review the latest game before making changes.</Text>
					<Action title="Review game" onPress={back} />
				</LeagueForm>
			) : canScore && view === 'result' ? (
				<ResultForm game={game} busy={busy} feedback={feedback} conflict={conflict} back={back}
					reload={reload} clearError={() => setError('')} submit={result} />
			) : manage && view === 'edit' ? (
				<ScheduleGame backRef={editBack} existing={game} league={league} close={back} saved={saved} reload={reload} openTeams={back} />
			) : manage && view === 'cancel' ? (
				<LeagueForm title="Cancel game" busy={busy} back={back}>
					<Matchup game={game} />
					<View style={[ui.row, { alignItems: 'flex-start' }]}>
						<TriangleAlert color={c.error} size={22} />
						<Text style={[ui.body, { flex: 1, color: c.text }]}>
							Everyone in the league will see the reason. This can’t be undone.
						</Text>
					</View>
					<LeagueInput label="Cancellation reason" placeholder="Court unavailable" value={reason} maxLength={255}
						editable={!busy && !conflict} onChangeText={value => { setReason(value); setError(''); }} />
					{feedback}
					{conflict ? <Action title="Refresh schedule" onPress={reload} /> : <>
						<Action title="Keep game" subtle disabled={busy} onPress={back} />
						<Pressable accessibilityRole="button" disabled={busy} onPress={cancel}
							style={{ backgroundColor: c.error, borderRadius: 12, padding: 14, minHeight: 48 }}>
							<Text style={[ui.body, { textAlign: 'center', fontWeight: '800', color: c.label }]}>
								{busy ? 'Cancelling…' : 'Confirm cancellation'}
							</Text>
						</Pressable>
					</>}
				</LeagueForm>
			) : (
				<SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
					<ScrollView contentContainerStyle={ui.page}>
						<Text accessibilityRole="header" style={[ui.title, { color: c.text }]}>Game details</Text>
						<Text style={[ui.body, { color: c.muted }]}>{league.name} · {season}</Text>
						<Matchup game={game} />
						{cancelled && <View style={{ backgroundColor: c.surface, padding: 16, borderRadius: 14, gap: 6 }}>
							<Text style={[ui.kicker, { color: c.error }]}>CANCELLATION REASON</Text>
							<Text style={[ui.body, { color: c.text }]}>{game.cancellationReason}</Text>
						</View>}
						<Text style={[ui.body, { color: c.text }]}>Home · {game.homeTeamName}{'\n'}Away · {game.awayTeamName}</Text>
						<Text style={[ui.body, { color: c.muted }]}>Your local time · {new Date(game.startsAt).toLocaleString()}</Text>
						{final && !!game.correctionReason && <View style={{ gap: 6, backgroundColor: c.surface, borderRadius: 14, padding: 16 }}>
							<Text style={[ui.kicker, { color: c.action }]}>SCORE CORRECTED</Text>
							<Text style={[ui.body, { color: c.text }]}>{game.correctionReason}</Text>
						</View>}
						{canScore && <Action title={final ? 'Correct result' : 'Enter result'} onPress={() => begin('result')} />}
						{manage && <Action subtle={canScore} title="Edit or reschedule" icon={<CalendarClock color={canScore ? c.action : c.label} size={19} />}
							onPress={() => begin('edit')} />}
						{game.revision > 0 && <Action subtle title={view === 'history' ? 'Hide history' : 'Change history'}
							icon={<History color={c.action} size={18} />} onPress={() => setView(view === 'history' ? undefined : 'history')} />}
						{view === 'history' && <HistoryList game={game} />}
						<Action title="Done" subtle={manage || canScore} onPress={close} />
						{manage && <Pressable accessibilityRole="button" onPress={() => begin('cancel')}
							style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
							<Text style={[ui.body, { color: c.error, fontWeight: '700' }]}>Cancel game</Text>
						</Pressable>}
					</ScrollView>
				</SafeAreaView>
			)}
		</Modal>
	);
}

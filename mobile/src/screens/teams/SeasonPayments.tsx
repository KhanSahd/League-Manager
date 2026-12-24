import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Season } from '../../../types';
import { money } from '../../api/fees';
import { balanceStatus, difference, reconciliation, unchanged, type Balance, type ExportKind, type Report } from '../../api/reconciliation';
import { Action, Choices, ui, usePalette } from '../../schedule/controls';
import { LeagueForm, LeagueInput } from '../leagues/LeagueForm';
import { Banner } from './Directory';
import { shareReport } from './shareReport';

type Props = { leagueId: string; seasons: Season[]; close: () => void };
type Page = 'overview' | 'compare' | 'export' | 'seasons' | Balance;
const filters = ['All', 'Due', 'Overpaid', 'Off roster'] as const;
const events = { PAYMENT: 'Payment', REFUND: 'Refund', WAIVE: 'Balance waived', RESTORE: 'Fee restored' };

export default function SeasonPayments(props: Props) {
	const [id, select] = useState<string>();
	const season = props.seasons.find(s => s.id === id) ?? props.seasons.find(s => s.active) ?? props.seasons[0];
	return season ? <Snapshot key={season.id} {...props} season={season} select={select} /> : null;
}

function Snapshot({ leagueId, seasons, season, close, select }: Props & {season: Season; select: (id: string) => void}) {
	const c = usePalette();
	const [page, show] = useState<Page>('overview');
	const [report, setReport] = useState<Report>();
	const [busy, setBusy] = useState(true);
	const [message, notify] = useState('');
	const [revision, refresh] = useState(0);
	const [query, search] = useState('');
	const [filter, choose] = useState<typeof filters[number]>('All');
	const [external, compare] = useState('');
	const active = useRef(false);
	const sharing = useRef(false);
	useEffect(() => {
		let current = true;
		active.current = true;
		reconciliation(leagueId, season.id).then(data => {
			if (current) setReport(data);
		}).catch(() => {
			if (current) notify('Couldn’t load payments. Check your connection and league access.');
		}).finally(() => { if (current) setBusy(false); });
		return () => { current = false; active.current = false; };
	}, [leagueId, season.id, revision]);

	function reload() {
		setBusy(true);
		setReport(undefined);
		notify('');
		refresh(revision + 1);
	}

	function back() {
		if (sharing.current) return;
		if (page === 'overview') return close();
		notify('');
		compare('');
		show('overview');
	}

	async function share(kind: ExportKind) {
		if (!report || busy || sharing.current) return;
		sharing.current = true;
		setBusy(true);
		notify('');
		try {
			const fresh = await reconciliation(leagueId, season.id);
			if (!active.current) return;
			if (!unchanged(report, fresh)) {
				setReport(fresh);
				show('overview');
				notify('Payments changed. Review the updated totals before exporting.');
				return;
			}
			try {
				await shareReport(fresh, kind, () => active.current);
			} catch {
				notify('Couldn’t share the CSV. Check file sharing on this device and try again.');
			}
		} catch {
			setReport(undefined);
			show('overview');
			notify('Couldn’t verify access and totals. Reload before exporting.');
		} finally {
			sharing.current = false;
			if (active.current) setBusy(false);
		}
	}

	const body = [ui.body, { color: c.text }];
	const meta = [ui.meta, { color: c.muted }];
	const card = { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 16, padding: 16, gap: 12 };
	const amount = (value: number) => money(value, report?.currency ?? '');
	const stat = (name: string, value: number) => <View style={[ui.wrap, { justifyContent: 'space-between' }]}>
		<Text style={meta}>{name}</Text>
		<Text style={[body, { fontWeight: '700', fontVariant: ['tabular-nums'] }]}>{amount(value)}</Text>
	</View>;
	const t = report?.totals;
	const delta = difference(external, t?.net ?? 0);
	const needle = query.trim().toLowerCase();
	const players = report?.players.filter(p => {
		if (filter === 'Due' && !p.due || filter === 'Overpaid' && !p.credit || filter === 'Off roster' && p.team !== null) return false;
		return [p.name, p.team, ...p.movements.map(m => m.reference)].some(value => value?.toLowerCase().includes(needle));
	}) ?? [];
	const count = report?.players.reduce((n, p) => n + p.movements.length, 0) ?? 0;
	const title = typeof page === 'object' ? 'Player balance' : page === 'compare' ? 'Compare total'
		: page === 'export' ? 'Export CSV' : 'Season payments';

	return <Modal visible animationType="slide" onRequestClose={back}>
		{page === 'seasons' ? <SafeAreaView style={{flex: 1, backgroundColor: c.canvas}}>
			<Choices title="Report season" options={seasons} selected={season.id} close={back}
				choose={id => { select(id); back(); }} />
		</SafeAreaView> : <LeagueForm key={title} title={title} back={back} busy={busy && !!report}>
			{message && <Text accessibilityRole="alert" style={[ui.body, { color: c.error }]}>{message}</Text>}
			{page === 'overview' && seasons.length > 1
				? <Action title={season.name} subtle onPress={() => show('seasons')} />
				: <Text style={meta}>{season.name}</Text>}
			{!report || !t ? busy ? <Text style={meta}>Loading payments…</Text>
				: <Action title="Retry" onPress={reload} />
			: page === 'overview' ? <>
				<Banner label="Net collected" title={amount(t.net)}>
					<Text style={[ui.meta, {color: '#E2E9F2'}]}>{amount(t.payments)} received · {amount(t.refunds)} refunded</Text>
				</Banner>
				<View style={card}>
					{stat('Roster fees', t.fees)}
					{stat('Waived balance', t.waived)}
					{stat('Outstanding', t.due)}
					{stat('Overpaid', t.credit)}
					{report.players.some(p => p.team === null) && <Text style={meta}>Net includes {amount(t.offRosterNet)} from players off roster.</Text>}
				</View>
				<View style={ui.wrap}>
					<View style={{flexGrow: 1}}><Action title="Compare total" onPress={() => show('compare')} /></View>
					<View style={{flexGrow: 1}}><Action title="Export CSV" subtle disabled={!report.players.length} onPress={() => show('export')} /></View>
				</View>
				<View style={[ui.row, { justifyContent: 'space-between' }]}>
					<Text style={[meta, {flex: 1}]}>As of {new Date(report.generatedAt).toLocaleString()}</Text>
					<Action title="Refresh" subtle onPress={reload} />
				</View>
				{report.players.length === 0 ? <Text style={body}>No players or transactions this season.</Text> : <>
					<LeagueInput label="Player balances" placeholder="Search player, team or receipt" value={query} onChangeText={search} />
					<View style={ui.wrap}>{filters.map(f => <Pressable accessibilityRole="button" key={f}
						accessibilityState={{selected: f === filter}} onPress={() => choose(f)} style={{minHeight: 44, justifyContent: 'center'}}>
						<Text style={[ui.meta, {color: filter === f ? c.action : c.muted, fontWeight: '700'}]}>{f}</Text>
					</Pressable>)}</View>
					{!players.length && <Text style={meta}>No matching players.</Text>}
					{players.map(p => <Pressable key={p.playerId} accessibilityRole="button" style={card} onPress={() => show(p)}>
						<Text style={[body, {fontWeight: '700'}]}>{p.name}{p.team ? ' · ' + p.team : ''}</Text>
						{stat(balanceStatus(p) + (p.due ? ' · due' : p.credit ? ' · credit' : ' · net'), p.due || p.credit || p.net)}
					</Pressable>)}
				</>}
			</> : page === 'compare' ? <>
				{stat('Net collected', t.net)}
				<Text style={meta}>Enter your season total after refunds, before processing fees. This comparison stays on this device and clears when you go back.</Text>
				<LeagueInput label={'External total (' + report.currency + ')'} keyboardType="decimal-pad" placeholder="0.00" value={external} onChangeText={compare} />
				{!!external && <Text accessibilityLiveRegion="polite" style={body}>{delta === undefined ? 'Enter a nonnegative amount with up to two decimal places.'
					: delta === 0 ? 'Totals match' : 'External total is ' + amount(Math.abs(delta)) + (delta > 0 ? ' higher' : ' lower')}</Text>}
			</> : page === 'export' ? <>
				{stat('Net collected', t.net)}
				<Text style={body}>Exports include the full season, even when the list is filtered. Share only with authorized recipients.</Text>
				<View style={card}>
					<Text style={meta}>{report.players.length} players · Names, IDs, current teams, fees and balances, including former players.</Text>
					<Action title="Player balances CSV" disabled={busy} onPress={() => share('balances')} />
				</View>
				<View style={card}>
					<Text style={meta}>{count} events · Names, IDs, team at entry, receipts, refunds, fee waivers and restorations.</Text>
					<Action title="Transactions CSV" subtle disabled={busy || !count} onPress={() => share('transactions')} />
				</View>
				{busy && <Text style={meta}>Preparing export…</Text>}
			</> : <>
				<Banner label={page.team ?? 'Off roster'} title={page.name}>
					<Text style={{color: '#E2E9F2'}}>{balanceStatus(page)}</Text>
				</Banner>
				<View style={card}>
					{stat('Roster fee', page.team === null ? 0 : report.fee)}
					{stat('Net collected', page.net)}
					{stat('Outstanding', page.due)}
					{stat('Overpaid', page.credit)}
				</View>
				<Text style={[ui.kicker, {color: c.muted}]}>Transactions</Text>
				{!page.movements.length && <Text style={meta}>No transactions yet.</Text>}
				{page.movements.slice().reverse().map(m => <View key={m.id} style={card}>
					{m.kind === 'PAYMENT' || m.kind === 'REFUND' ? stat(events[m.kind], m.amount) : <Text style={body}>{events[m.kind]}</Text>}
					<Text style={meta}>{new Date(m.recordedAt).toLocaleString()} · {m.teamAtEntry ?? 'Team unavailable'}</Text>
					{!!m.reference && <Text selectable style={body}>{m.reference}</Text>}
				</View>)}
			</>}
		</LeagueForm>}
	</Modal>;
}

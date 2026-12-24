import { api } from './client';

export type Movement = {
	id: string; recordedAt: string; kind: 'PAYMENT' | 'REFUND' | 'WAIVE' | 'RESTORE';
	amount: number; reference: string; teamAtEntry: string | null;
};
export type Balance = {
	playerId: string; name: string; team: string | null; waived: boolean;
	payments: number; refunds: number; net: number; due: number; credit: number; movements: Movement[];
};
export type Report = {
	league: string; season: string; currency: string; fee: number; generatedAt: string;
	totals: { fees: number; waived: number; payments: number; refunds: number; net: number;
		due: number; credit: number; offRosterNet: number };
	players: Balance[];
};
export type ExportKind = 'balances' | 'transactions';

export function reconciliation(league: string, season: string) {
	return api<Report>('/leagues/' + league + '/seasons/' + season + '/reconciliation');
}

export function unchanged(a: Report, b: Report) {
	return JSON.stringify({...a, generatedAt: ''}) === JSON.stringify({...b, generatedAt: ''});
}

export function difference(text: string, net: number) {
	const parts = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(text.trim());
	if (!parts) return undefined;
	const value = Number(parts[1]) * 100 + Number((parts[2] ?? '').padEnd(2,'0'));
	return Number.isSafeInteger(value) ? value-net : undefined;
}

export function balanceStatus(row: Balance) {
	if (row.team === null) return 'Off roster';
	if (row.credit) return 'Overpaid';
	if (row.waived) return 'Waived';
	if (row.due) return row.net ? 'Partial' : 'Unpaid';
	return row.net ? 'Paid' : 'No fee';
}

// Every free-text cell is quoted and formula-like prefixes are neutralized.
// Numeric cells are generated only from server-side integer minor units.
function textCell(value: string) {
	const clean = value.replace(/[\u0000-\u001f\u007f]+/g,' ').trim();
	const safe = /^[=+@\-＝＋－＠]/u.test(clean) ? "'" + clean : clean;
	return '"' + safe.replace(/"/g,'""') + '"';
}

function decimal(value: number) {
	if (!Number.isSafeInteger(value)) throw new Error('Invalid amount');
	return (value/100).toFixed(2);
}

export function csv(report: Report, kind: ExportKind) {
	const header = ['League','Season','Currency','Snapshot UTC','Player ID','Player'];
	const common = [report.league,report.season,report.currency,report.generatedAt].map(textCell);
	const rows: string[][] = [];
	if (kind === 'balances') {
		rows.push([...header,'Current team','Status','Roster fee','Waived balance','Payments','Refunds','Net','Due','Credit']);
		for (const p of report.players) {
			const fee = p.team === null ? 0 : report.fee;
			rows.push([...common,textCell(p.playerId),textCell(p.name),textCell(p.team ?? ''),textCell(balanceStatus(p)),
				...[fee,p.waived ? Math.max(0,fee-p.net) : 0,p.payments,p.refunds,p.net,p.due,p.credit].map(decimal)]);
		}
	} else {
		rows.push([...header,'Team at entry','Event ID','Recorded UTC','Type','Signed amount','Receipt reference']);
		const events = report.players.flatMap(p => p.movements.map(m => ({p,m})));
		events.sort((a,b) => Date.parse(a.m.recordedAt)-Date.parse(b.m.recordedAt));
		for (const {p,m} of events) {
			const cash = m.kind==='PAYMENT' || m.kind==='REFUND';
			rows.push([...common,...[p.playerId,p.name,m.teamAtEntry ?? '',m.id,m.recordedAt,m.kind].map(textCell),
				decimal(cash ? (m.kind==='REFUND' ? -m.amount : m.amount) : 0),textCell(cash ? m.reference : '')]);
		}
	}
	return '\uFEFF' + rows.map(row => row.join(',')).join('\r\n') + '\r\n';
}

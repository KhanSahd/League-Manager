import { api } from './client';
import type { Scope } from './registration';

export type Rule = { revision: number; fee: number; currency: string; waiverVersion: number; wording: string };
export const decisions = { NOT_REVIEWED: 'Not reviewed', ELIGIBLE: 'Eligible', INELIGIBLE: 'Ineligible' };
export const actions = {
	RELEASE: 'Mark eligible', HOLD: 'Mark ineligible', ACCEPT: 'Record signature', REVOKE: 'Revoke signature',
	PAYMENT: 'Record payment', REFUND: 'Record refund', WAIVE: 'Waive fee', RESTORE: 'Restore fee',
};
export type Kind = keyof typeof actions;
export type Activity = {
	ruleRevision: number; kind: Kind; amount: number; detail: string; signedOn?: string | null; recordedAt: string;
};
export type Row = {
	entryId: string; name: string; status: keyof typeof decisions;
	details?: { accepted: boolean; waived: boolean; net: number; due: number; events: Activity[] };
};
export type Board = { active: boolean; rules?: Rule[]; players: Row[] };
export type RecordInput = Omit<Activity, 'recordedAt'> & { expected: number; requestId: string };

function path(s: Scope) {
	return '/leagues/' + s.leagueId + '/seasons/' + s.seasonId + '/teams/' + s.teamId + '/checks';
}
export function getChecks(scope: Scope) {
	return api<Board>(path(scope));
}
type RulesScope = Omit<Scope,'teamId'>;
function seasonPath(scope: RulesScope) {
	return '/leagues/'+scope.leagueId+'/seasons/'+scope.seasonId+'/registration-rules';
}
export function seasonRules(leagueId:string,seasonId:string) {
	return api<Board>(seasonPath({leagueId,seasonId}));
}
export function saveRules(scope: Scope | RulesScope, current: Rule, fee: number, currency: string, wording: string) {
	return api<Board>('teamId' in scope ? path(scope) + '/rules' : seasonPath(scope), {
		method: 'PUT', body: JSON.stringify({expected: current.revision, fee, currency, wording: wording.trim()}),
	});
}
export function recordCheck(scope: Scope, entry: string, body: RecordInput) {
	return api<Board>(path(scope) + '/' + entry, {method:'POST', body:JSON.stringify(body)});
}
export function waiverStatus(rule: Rule, row: Row) {
	if (!rule.wording) return 'Not required';
	return row.details?.accepted ? 'Signed' : 'Missing';
}
export function signedDate(value: string) {
	const date = new Date(value + 'T00:00:00Z');
	return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(date.getTime()) &&
		date.toISOString().slice(0,10) === value && date.getTime() <= Date.now();
}

import { useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { actions, recordCheck, saveRules, signedDate, type Board, type Kind, type Row, type Rule } from '../../api/checks';
import { cents, money } from '../../api/fees';
import type { Scope } from '../../api/registration';
import { Action, ui, usePalette } from '../../schedule/controls';
import { LeagueInput, useLeagueAction } from '../leagues/LeagueForm';
import { ApiError } from '../../api/client';

type Props = {
	scope: Scope; rule: Rule; saved: (board: Board) => void; reload: () => void;
	lock: (busy: boolean) => void;
};

function useSave({ saved, lock, reload }: Omit<Props,'scope'>) {
	const action = useLeagueAction();
	const [conflict, setConflict] = useState(false);
	function submit(task: () => Promise<Board>) {
		return action.run('save', async () => {
			lock(true);
			try {
				saved(await task());
			} catch (error) {
				if (error instanceof ApiError && [403,404].includes(error.status)) {
					reload();
					return;
				}
				if (error instanceof ApiError && error.status === 409) {
					setConflict(true);
					throw new Error('Access or registration data changed. Reload before continuing.');
				}
				if (error instanceof ApiError && error.status === 400) throw new Error('Check the entered details and try again.');
				throw new Error('Couldn’t confirm the save. Retry without changing the form or reload to check history.');
			} finally {
				lock(false);
			}
		});
	}
	return { ...action, conflict, submit };
}

export function RuleForm(props: Omit<Props,'scope'> & {scope:Omit<Scope,'teamId'> | Scope}) {
	const c = usePalette();
	const {rule} = props;
	const [fee,setFee] = useState((rule.fee/100).toFixed(2));
	const [currency,setCurrency] = useState(rule.currency);
	const [text,setText] = useState(rule.wording);
	const {feedback, busy, setError, conflict, submit} = useSave(props);
	const amount = cents(fee);
	function save() {
		if (amount === undefined) return setError('Enter a fee from 0 to 999999.99 with up to two decimal places.');
		return submit(() => saveRules(props.scope,rule,amount,currency,text));
	}
	return <>
		<Text style={[ui.body,{color:c.text}]}>These settings apply to every team in this season. Eligibility stays manual.</Text>
		<LeagueInput label="Fee per player" keyboardType="decimal-pad" value={fee} editable={!busy} onChangeText={setFee} />
		{rule.revision === 0 ? <>
			<View style={ui.row}>
				{['USD','CAD'].map(code=><Pressable key={code} accessibilityRole="radio" accessibilityState={{checked:currency===code}}
					disabled={busy} onPress={()=>setCurrency(code)} style={{flex:1,backgroundColor:currency===code?c.action:c.surface,padding:14,borderRadius:12}}>
					<Text style={[ui.body,{textAlign:'center',fontWeight:'700',color:currency===code?c.label:c.text}]}>{code}</Text>
				</Pressable>)}
			</View>
			<Text style={[ui.meta,{color:c.muted}]}>Currency locks after the first save. Use zero for no fee.</Text>
		</> : <Text style={[ui.meta,{color:c.muted}]}>Season currency · {currency}</Text>}
		<View style={{gap:8}}>
			<Text style={[ui.body,{color:c.text,fontWeight:'700'}]}>Waiver wording</Text>
			<TextInput multiline textAlignVertical="top" maxLength={12000} editable={!busy}
				style={[ui.input,ui.body,{minHeight:148,backgroundColor:c.surface,color:c.text,borderColor:c.line}]}
				accessibilityLabel="Waiver wording" placeholder="Enter the waiver players must accept" placeholderTextColor={c.muted}
				value={text} onChangeText={setText}/>
			<Text style={[ui.meta,{color:c.muted}]}>Leave blank for no waiver. New wording requires new signatures. Existing records stay in history.</Text>
		</View>
		{amount !== undefined && rule.fee!==amount && <Text style={[ui.body,{color:c.action}]}>All balances will use {money(amount,currency)}. Payments and fee waivers will be kept.</Text>}
		{feedback}
		{conflict ? <Action title="Reload checks" onPress={props.reload}/> :
			<Action title={busy?'Saving…':'Save season settings'} disabled={busy} onPress={save}/>}
	</>;
}

export function EventForm(props: Props & { row: Row; kind: Kind }) {
	const c = usePalette();
	const {row,rule,kind} = props;
	const {feedback,busy,conflict,setError,submit} = useSave(props);
	const request = useRef<{key:string; id:string} | null>(null);
	const details = row.details!;
	const funds = kind==='PAYMENT' || kind==='REFUND';
	const maximum = kind==='PAYMENT' ? details.due : details.net;
	const [amount,setAmount] = useState('');
	const [detail,setDetail] = useState('');
	const [date,setDate] = useState('');
	const required = kind==='ACCEPT' || kind==='REVOKE' || kind==='WAIVE';
	const label = kind==='ACCEPT' ? 'Signer name' : funds ? 'Receipt reference (optional)' : required ? 'Reason' : 'Private note (optional)';
	function save() {
		if (required && !detail.trim()) return setError('Enter the ' + label.toLowerCase() + '.');
		if (kind==='ACCEPT' && !signedDate(date.trim())) return setError('Use a valid date through today in YYYY-MM-DD format.');
		const value = funds ? cents(amount) : 0;
		if (value===undefined || (funds && (!value || value>maximum))) return setError('Enter a positive amount up to ' + money(maximum,rule.currency) + '.');
		const input = {kind,expected:details.events.length,ruleRevision:rule.revision,amount:value,detail:detail.trim(),
			signedOn:kind==='ACCEPT'?date.trim():undefined};
		const key = JSON.stringify(input);
		return submit(() => {
			if (request.current?.key!==key) request.current={key,id:randomUUID()};
			return recordCheck(props.scope,row.entryId,{...input,requestId:request.current.id});
		});
	}
	return <>
		<Text style={[ui.heading,{color:c.text}]}>{row.name}</Text>
		{funds && <>
			<Text style={[ui.body,{color:c.muted}]}>Record money already {kind==='PAYMENT'?'received':'returned'} outside LockTalk. Do not enter bank or card information.</Text>
			<LeagueInput label={'Amount · '+rule.currency} value={amount} editable={!busy} keyboardType="decimal-pad" placeholder="0.00" onChangeText={setAmount} />
			<Text style={[ui.meta,{color:c.muted}]}>{kind==='PAYMENT'?'Balance due':'Available to refund'} · {money(maximum,rule.currency)}</Text>
		</>}
		{kind==='ACCEPT' && <>
			<Text style={[ui.body,{color:c.text}]}>Confirm this person signed waiver version {rule.waiverVersion} outside LockTalk.</Text>
			<Text style={[ui.body,{color:c.text,backgroundColor:c.surface,borderRadius:12,padding:14}]}>{rule.wording}</Text>
			<LeagueInput label="Date signed" value={date} editable={!busy} placeholder="YYYY-MM-DD" onChangeText={setDate} maxLength={10}/>
		</>}
		{(kind==='HOLD'||kind==='RELEASE') && <Text style={[ui.body,{color:c.muted}]}>This decision stays in effect for the season until an admin changes it. Payments and waiver records stay unchanged.</Text>}
		{kind==='WAIVE' && <Text style={[ui.body,{color:c.muted}]}>This waives the season fee, including future fee changes. No money is refunded.</Text>}
		{kind==='RESTORE' && <Text style={[ui.body,{color:c.muted}]}>Apply the current season fee again, less payments already recorded.</Text>}
		<LeagueInput label={label} value={detail} editable={!busy} maxLength={160} onChangeText={setDetail}/>
		{feedback}
		{conflict ? <Action title="Reload checks" onPress={props.reload}/> :
			<Action title={busy?'Saving…':actions[kind]} onPress={save} disabled={busy}/>}
	</>;
}

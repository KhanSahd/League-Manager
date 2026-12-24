import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { actions, decisions, getChecks, waiverStatus, type Board, type Kind, type Row, type Rule } from '../../api/checks';
import { money } from '../../api/fees';
import type { Scope } from '../../api/registration';
import { Action, ui, usePalette } from '../../schedule/controls';
import { LeagueForm } from '../leagues/LeagueForm';
import { Banner } from './Directory';
import { EventForm, RuleForm } from './CheckForms';

const labels: Record<Kind,string> = {
	HOLD:'Marked ineligible', RELEASE:'Marked eligible', ACCEPT:'Signature recorded', REVOKE:'Signature revoked',
	PAYMENT:'Payment', REFUND:'Refund', WAIVE:'Fee waived', RESTORE:'Fee restored',
};

function Status({row}: {row: Row}) {
	const c = usePalette();
	return <Text style={[ui.meta,{fontWeight:'800',color:row.status==='INELIGIBLE'?c.error:row.status==='ELIGIBLE'?c.action:c.muted}]}>
		{decisions[row.status]}
	</Text>;
}

function PlayerChecks({row,rules,edit,choose}: {row: Row; rules: Rule[]; edit: boolean; choose: (kind:Kind)=>void}) {
	const c = usePalette();
	const [expanded,setExpanded] = useState<number>();
	const rule = rules[rules.length-1];
	const d = row.details!;
	const card = {padding:16,gap:12,borderRadius:16,backgroundColor:c.surface};
	function button(kind:Kind) {
		return edit && <Pressable key={kind} accessibilityRole="button" onPress={()=>choose(kind)}
			style={[ui.row,{minHeight:46,borderTopWidth:1,borderColor:c.line}]}>
			<Text style={[ui.body,{color:c.action,fontWeight:'700',flex:1}]}>{actions[kind]}</Text>
			<ChevronRight color={c.action} size={17}/>
		</Pressable>;
	}
	const amount = (value:number) => money(value,rule.currency);
	return <>
		<View style={card}>
			<Text style={[ui.heading,{color:c.text}]}>{row.name}</Text>
			<Status row={row}/>
			<Text style={[ui.meta,{color:c.muted}]}>Only a manual decision changes eligibility.</Text>
			{row.status!=='ELIGIBLE' && button('RELEASE')}
			{row.status!=='INELIGIBLE' && button('HOLD')}
		</View>
		<View style={card}>
			<Text style={[ui.heading,{color:c.text}]}>Waiver · {waiverStatus(rule,row)}</Text>
			{!!rule.wording && <>
				<Text style={[ui.meta,{color:c.muted}]}>Version {rule.waiverVersion}</Text>
				{button(d.accepted?'REVOKE':'ACCEPT')}
			</>}
		</View>
		<View style={card}>
			<Text style={[ui.heading,{color:c.text}]}>{d.waived?'Fee waived':amount(d.due)+' due'}</Text>
			<Text style={[ui.body,{color:c.muted}]}>Season fee · {amount(rule.fee)}</Text>
			<Text style={[ui.body,{color:c.muted}]}>Paid after refunds · {amount(d.net)}</Text>
			{d.net>rule.fee && <Text style={[ui.meta,{color:c.action}]}>Overpaid · {amount(d.net-rule.fee)}</Text>}
			{d.due>0 && button('PAYMENT')}
			{d.net>0 && button('REFUND')}
			{d.waived?button('RESTORE'):d.due>0 && button('WAIVE')}
		</View>
		<Text style={[ui.heading,{color:c.text}]}>History</Text>
		{!d.events.length && <Text style={[ui.body,{color:c.muted}]}>No activity yet.</Text>}
		{d.events.slice().reverse().map((event,index)=>{
			const original = rules[event.ruleRevision];
			return <View key={d.events.length-index} style={card}>
				<Text style={[ui.body,{color:c.text,fontWeight:'700'}]}>{labels[event.kind]}{event.amount?' · '+amount(event.amount):''}</Text>
				{!!event.detail && <Text style={[ui.body,{color:c.text}]}>{event.detail}</Text>}
				{!!event.signedOn && <Text style={[ui.meta,{color:c.muted}]}>Signed {event.signedOn}</Text>}
				<Text style={[ui.meta,{color:c.muted}]}>Recorded {new Date(event.recordedAt).toLocaleString()}</Text>
				{event.kind==='ACCEPT' && <>
					<Action subtle title={expanded===index?'Hide wording':'View waiver v'+original.waiverVersion}
						onPress={()=>setExpanded(expanded===index?undefined:index)}/>
					{expanded===index && <Text style={[ui.body,{color:c.text}]}>{original.wording}</Text>}
				</>}
			</View>;
		})}
	</>;
}

type Props = {scope:Scope; name:string; season:string; admin:boolean; close:()=>void};
export function RegistrationChecks({scope,name,season,admin,close}: Props) {
	const c = usePalette();
	const [board,setBoard] = useState<Board>();
	const [entry,setEntry] = useState<string>();
	const [kind,setKind] = useState<Kind>();
	const [settings,setSettings] = useState(false);
	const [locked,lock] = useState(false);
	const [attempt,retry] = useState(0);
	const [failed,setFailed] = useState(false);
	const [pending,setPending] = useState(false);
	const {leagueId,seasonId,teamId} = scope;
	useEffect(()=>{
		let current=true;
		getChecks({leagueId,seasonId,teamId}).then(value=>{
			if (current) setBoard(value);
		}).catch(()=>{ if (current) setFailed(true); });
		return ()=>{ current=false; };
	},[leagueId,seasonId,teamId,attempt]);
	function back() {
		if (locked) return;
		if (kind) setKind(undefined);
		else if (settings) setSettings(false);
		else if (entry) setEntry(undefined);
		else close();
	}
	function reload() {
		setFailed(false);
		setBoard(undefined);
		setKind(undefined);
		setEntry(undefined);
		setSettings(false);
		retry(n=>n+1);
	}
	const rules=admin?board?.rules:undefined;
	const rule=rules?.[rules.length-1];
	const row=rules && board?.players.find(r=>r.entryId===entry);
	const form=rule && {scope,rule,lock,reload,saved:(next:Board)=>{
		setBoard(next);
		setKind(undefined);
		setSettings(false);
	}};
	const title=settings?'Season settings':kind?actions[kind]:row?'Player checks':'Eligibility';
	const players=board?.players ?? [];
	const outstanding=players.reduce((total,p)=>total+(p.details?.due ?? 0),0);
	const eligible=players.filter(p=>p.status==='ELIGIBLE').length;
	const remaining=players.filter(p=>p.status==='NOT_REVIEWED').length;
	return <Modal animationType="slide" onRequestClose={back}>
		<LeagueForm key={title} title={title} busy={locked} back={back}>
			{failed ? <>
				<Text accessibilityRole="alert" style={[ui.body,{color:c.error}]}>Couldn’t load checks. Verify your connection and team access.</Text>
				<Action title="Try again" onPress={reload}/>
			</> : !board ? <ActivityIndicator accessibilityLabel="Loading checks" color={c.action}/> :
				settings && form ? <RuleForm {...form}/> :
					kind && row && form ? <EventForm {...form} row={row} kind={kind}/> :
						row && rules ? <PlayerChecks row={row} rules={rules} edit={board.active} choose={setKind}/> : <>
							<Banner label={season.toUpperCase()+(board.active?'':' · READ ONLY')} title={name}>
								<Text style={[ui.body,{color:'white'}]}>{eligible} eligible · {remaining} not reviewed · {players.length-eligible-remaining} ineligible</Text>
								{rule && <Text style={[ui.body,{color:'#FFAD85',fontWeight:'700'}]}>{money(outstanding,rule.currency)} outstanding</Text>}
							</Banner>
							{rule && board.active && <Action title="Season settings" onPress={()=>setSettings(true)} subtle/>}
							{rule && <Text style={[ui.meta,{color:c.muted}]}>Fee · {money(rule.fee,rule.currency)}    Waiver · {rule.wording?'v'+rule.waiverVersion:'Not required'}</Text>}
							<View style={ui.wrap}>
								<Action title={pending?'Show everyone':'Not reviewed ('+remaining+')'} subtle onPress={()=>setPending(!pending)}/>
								<Action title="Refresh" subtle onPress={reload}/>
							</View>
							{(!players.length || (pending && !remaining)) && <Text style={[ui.body,{color:c.muted}]}>{players.length?'All players reviewed.':'Register a player to start reviewing eligibility.'}</Text>}
							{players.filter(p=>!pending || p.status==='NOT_REVIEWED').map(p=>
								<Pressable key={p.entryId} disabled={!rule} accessibilityRole={rule?'button':'text'}
									onPress={()=>setEntry(p.entryId)} style={[ui.row,{backgroundColor:c.surface,padding:16,borderRadius:16}]}>
									<View style={{flex:1,gap:6}}>
										<Text style={[ui.body,{color:c.text,fontWeight:'800'}]}>{p.name}</Text>
										<Status row={p}/>
										{rule && p.details && <Text style={[ui.meta,{color:c.muted}]}>Waiver · {waiverStatus(rule,p)}   {p.details.waived?'Fee waived':money(p.details.due,rule.currency)+' due'}</Text>}
									</View>
									{rule && <ChevronRight color={c.action} size={19}/>}
								</Pressable>)}
						</>}
		</LeagueForm>
	</Modal>;
}

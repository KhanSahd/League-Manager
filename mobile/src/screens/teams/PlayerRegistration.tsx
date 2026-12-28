import { PositionPicker } from './PositionPicker';
import { useEffect, useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { apply, available, myApplications, offer, signupKey, updateMine, type Mine, type Offer } from '../../api/intake';
import { ApiError } from '../../api/client';
import { money } from '../../api/fees';
import { useAppDispatch } from '../../redux/hooks';
import { fetchMyLeagues } from '../../redux/slices/leaguesSlice';
import { Action, ui, usePalette } from '../../schedule/controls';
import { LeagueInput, useLeagueAction } from '../leagues/LeagueForm';
import { Banner, FormModal } from './Directory';

const statuses = { PENDING:'Awaiting review', WAITLISTED:'Waitlisted', REJECTED:'Declined', APPROVED:'Approved', WITHDRAWN:'Withdrawn' };

export default function PlayerRegistration({ initial='', close }: {initial?:string; close:()=>void}) {
	const c=usePalette();
	const dispatch=useAppDispatch();
	const {busy,feedback,run,setError}=useLeagueAction();
	const [link,change]=useState(initial);
	const [rows,list]=useState<Mine[]>();
	const [attempt,retry]=useState(0);
	const [failed,fail]=useState(false);
	const [form,show]=useState<Offer>();
	const [selected,select]=useState('');
	const [position,edit]=useState('');
	const [accepted,accept]=useState(false);
	const [update,review]=useState<Mine>();
	const [withdraw,leave]=useState(false);
	const [saved,notify]=useState('');
	const terms=form?.terms ?? update?.updatedTerms;
	const team=form?.teams.find(t=>t.id===selected);
	const body=[ui.body,{color:c.text}];
	const meta=[ui.meta,{color:c.muted}];
	const panel={padding:16, gap:12, backgroundColor:c.surface, borderRadius:16};
	useEffect(()=>{
		let current=true;
		myApplications().then(result=>{
			if (!current) return;
			list(result);
			if (result.some(r=>r.status==='APPROVED')) void dispatch(fetchMyLeagues());
		}).catch(()=>{if (current) fail(true);});
		return ()=>{current=false;};
	},[attempt,dispatch]);

	function reset() {
		show(undefined); review(undefined); leave(false); accept(false); select(''); edit(''); setError(''); notify('');
	}
	function back() {
		if (form || update) reset(); else close();
	}
	function open() {
		void run('lookup',async()=>{
			const key=signupKey(link);
			if (!key) throw Error('Paste the complete registration link for this server.');
			try { show(await offer(key)); }
			catch (e) {
				throw Error(e instanceof ApiError && e.status===404 ? 'This link is closed, expired or unavailable.' : 'Couldn’t load the form. Check your connection and try again.');
			}
		});
	}
	function submit() {
		void run('submit',async()=>{
			try {
				if (form && team) list(await apply(signupKey(link),team.id,position,form.terms.revision,accepted));
				else if (update) list(await updateMine(update,withdraw,accepted));
				else return;
				reset(); change(''); notify(withdraw?'Application withdrawn.':form?'Application submitted.':'Terms accepted.');
			} catch(e) {
				if (e instanceof ApiError && [400,409].includes(e.status)) throw e;
				throw Error('Couldn’t confirm the change. Go back and refresh My applications before retrying.');
			}
		});
	}
	return <FormModal key={form?'form':update?'update':'list'} title={form?'Apply to play':update?'Review application':'Player registration'} close={back} busy={busy}>
		{!form && !update ? <>
			<LeagueInput label="Registration link" placeholder="Paste your link" autoCapitalize="none" value={link} editable={!busy}
				onChangeText={text=>{change(text);notify('');setError('');}} />
			{feedback}
			<Action title={busy?'Checking…':'View registration form'} disabled={!link.trim() || busy} onPress={open}/>
			{!!saved && <Text accessibilityRole="alert" style={body}>{saved}</Text>}
			<View style={[ui.wrap,{alignItems:'center',justifyContent:'space-between'}]}>
				<Text style={[ui.heading,{color:c.text}]}>My applications</Text>
				<Action title="Refresh" subtle disabled={busy} onPress={()=>{list(undefined);fail(false);notify('');retry(n=>n+1);}}/>
			</View>
			{!rows && <Text style={meta}>{failed?'Couldn’t load applications. Check your connection and refresh.':'Loading applications…'}</Text>}
			{rows?.length===0 && <Text style={meta}>No applications yet. Ask a commissioner for a registration link.</Text>}
			{rows?.map(r=><View key={r.id} style={panel}>
				<Text style={[ui.kicker,{color:c.action}]}>{statuses[r.status]}</Text>
				<Text style={[ui.heading,{color:c.text}]}>{r.league}</Text>
				<Text style={body}>{r.season} · {r.team}</Text>
				{!!r.place && r.active && <>
					<Text style={meta}>Team queue position {r.place} · Reviewed in order</Text>
					{r.updatedTerms && <Action title="Review updated terms" disabled={busy} onPress={()=>{reset();review(r);}}/>}
					<Action title="Withdraw" subtle disabled={busy} onPress={()=>{reset();review(r);leave(true);}}/>
				</>}
				{!r.active && <Text style={meta}>Inactive season</Text>}
				{r.status==='APPROVED' && <Text style={meta}>Check Teams for your current roster. Eligibility is reviewed separately.</Text>}
			</View>)}
		</> : <>
			<Banner title={form?.league ?? update?.league ?? ''} label={form?.season ?? update?.season ?? ''}>
				<Text style={[ui.body,{color:'#E2E9F2'}]}>{form?.name ?? update?.team}</Text>
			</Banner>
			{withdraw ? <Text style={body}>Withdraw permanently? You’ll lose your place and cannot reapply this season.</Text> : <>
				{form && <>
					<Text style={meta}>{form.deadline?'Apply by '+new Date(form.deadline).toLocaleString():'No deadline set'} · One application per season</Text>
					<Text style={[ui.heading,{color:c.text}]}>Choose a team</Text>
					{form.teams.map(t=>{
						const spots=available(t);
						return <Pressable key={t.id} accessibilityRole="radio" accessibilityState={{checked:selected===t.id}}
							disabled={busy} onPress={()=>select(t.id)} style={[panel,{gap:4,borderWidth:2,borderColor:selected===t.id?c.action:c.line}]}>
							<Text style={[ui.body,{fontWeight:'700',color:c.text}]}>{t.name}</Text>
							<Text style={meta}>{spots===null?'Open':spots===0?'Waitlist only':spots+' open '+(spots===1?'spot':'spots')}</Text>
						</Pressable>;
					})}
					{!form.teams.length && <Text style={meta}>No teams are accepting applications.</Text>}
					<PositionPicker sport={form.sport} value={position} change={edit} disabled={busy}/>
					<Text style={meta}>Applications are reviewed in order. Approval adds you to the league and team. Your existing league role stays the same.</Text>
				</>}
				{terms && <View style={panel}>
					<Text style={body}>Season fee · {money(terms.fee,terms.currency)}</Text>
					<Text style={meta}>Payments are arranged with the league.</Text>
					{terms.wording ? <>
						<Text style={[ui.heading,{color:c.text}]}>Season waiver</Text>
						<Text style={body}>{terms.wording}</Text>
						<View style={ui.row}>
							<Text style={[body,{flex:1}]}>I have read and accept this waiver.</Text>
							<Switch accessibilityLabel="Accept waiver" value={accepted} onValueChange={accept} disabled={busy}/>
						</View>
					</> : <Text style={meta}>No waiver required.</Text>}
				</View>}
			</>}
			{feedback}
			<Action title={busy?'Saving…':withdraw?'Confirm withdrawal':update?'Accept updated terms':team && available(team)===0?'Join waitlist':'Submit application'}
				disabled={busy || (!!form && !team) || (!withdraw && !!terms?.wording && !accepted)} onPress={submit}/>
		</>}
	</FormModal>;
}

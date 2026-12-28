import { useEffect, useRef, useState } from 'react';
import { Pressable, Share, Switch, Text, View } from 'react-native';
import { ApiError } from '../../api/client';
import { money } from '../../api/fees';
import { configure, deadline, decide, intake, settings, signupLink, type Dashboard, type Item } from '../../api/intake';
import { Action, ui, usePalette } from '../../schedule/controls';
import { LeagueInput, useLeagueAction } from '../leagues/LeagueForm';
import { Banner, FormModal } from './Directory';

type Props = { leagueId:string; season:{id:string;name:string}; close:()=>void };
type Screen = 'overview' | 'settings' | 'review' | 'approve' | 'reject';

function localDay(instant:string|null) {
	if (!instant) return '';
	const d=new Date(instant);
	return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}

export default function RegistrationDesk({leagueId,season,close}:Props) {
	const c=usePalette();
	const {run,busy,feedback,setError}=useLeagueAction();
	const [board,show]=useState<Dashboard>();
	const [failed,fail]=useState(false);
	const [attempt,retry]=useState(0);
	const [screen,go]=useState<Screen>('overview');
	const [item,select]=useState<Item>();
	const [match,pick]=useState('');
	const [open,toggle]=useState(false);
	const [date,setDate]=useState('');
	const [limits,setLimits]=useState<Record<string,string>>({});
	const [notice,notify]=useState('');
	const live=useRef(false);
	const card={backgroundColor:c.surface,borderRadius:16,padding:16,gap:10};
	const body=[ui.body,{color:c.text}];
	const meta=[ui.meta,{color:c.muted}];
	const heading=[ui.heading,{color:c.text}];
	const club=board?.teams.find(t=>t.id===item?.team);
	const linked=item?.matches.find(m=>m.linked);
	const ready=item && !item.waitlisted && !item.outdated && item.place===1 && !!match;
	useEffect(()=>{
		let current=true;
		live.current=true;
		intake(leagueId,season.id).then(b=>{if(current) show(b);}).catch(()=>{if(current) fail(true);});
		return ()=>{ current=false; live.current=false; };
	},[leagueId,season.id,attempt]);

	function move(next:Screen) {
		setError(''); notify(''); go(next);
	}
	function back() {
		if (screen==='overview') close();
		else move(screen==='approve'||screen==='reject'?'review':'overview');
	}
	function reload() {
		show(undefined); fail(false); move('overview'); retry(n=>n+1);
	}
	function submit(task:()=>Promise<Dashboard>,success:string) {
		void run('save',async()=>{
			try {
				const updated=await task();
				show(updated);move('overview');notify(success);
			} catch (e) {
				if (e instanceof ApiError && e.status===400) throw e;
				if (e instanceof Error && !(e instanceof ApiError) && !(e instanceof TypeError)) throw e;
				show(undefined);fail(true);move('overview');
				throw Error(e instanceof ApiError && e.status===409?e.message:'Couldn’t confirm the change. Reload to verify access and current status.');
			}
		});
	}
	function share() {
		void run('share',async()=>{
			let fresh:Dashboard;
			try { fresh=await intake(leagueId,season.id); }
			catch { show(undefined);fail(true);throw Error('Couldn’t verify registration. Reload and try again.'); }
			if (!live.current) return;
			show(fresh);
			if (!fresh.open || !fresh.key || fresh.key!==board?.key || fresh.revision!==board.revision)
				throw Error('Registration changed. Review the current settings before sharing.');
			await Share.share({message:signupLink(fresh.key)});
		});
	}
	const title={overview:'Registration',settings:'Registration settings',review:'Review player',approve:'Confirm approval',reject:'Confirm rejection'};
	return <FormModal key={screen} title={title[screen]} busy={busy} close={back}>
		{!!notice && <Text accessibilityRole="alert" style={body}>{notice}</Text>}
		{!board ? <>
			<Text style={meta}>{failed?'Registration unavailable. Check your connection, league role and active season.':'Loading registration…'}</Text>
			{feedback}
			{failed && <Action title="Reload" onPress={reload}/>}
		</> : screen==='overview' ? <>
			<Banner title={season.name} label={board.open?'Registration open':board.key?'Deadline passed':'Registration closed'}>
				<Text style={[ui.body,{color:'#E2E9F2'}]}>{board.queue.length} in queue · {board.approved} approved · {board.rejected} declined</Text>
			</Banner>
			<View style={card}>
				<Text style={body}>{money(board.terms.fee,board.terms.currency)} · {board.terms.wording?'Waiver required':'No waiver required'}</Text>
				<Text style={meta}>{board.deadline?'Deadline · '+new Date(board.deadline).toLocaleString():'No deadline set'}</Text>
				<Text style={meta}>Set fees and waiver wording in league settings → Fees and waivers.</Text>
			</View>
			{feedback}
			{board.open && <Action title="Share registration link" disabled={busy} onPress={share}/>}
			<Action title="Registration settings" subtle disabled={busy} onPress={()=>{
				toggle(board.open);setDate(localDay(board.deadline));
				setLimits(Object.fromEntries(board.teams.map(t=>[t.id,String(t.capacity??'')])));
				move('settings');
			}}/>
			<View style={[ui.wrap,{alignItems:'center',justifyContent:'space-between'}]}>
				<Text style={heading}>Team queues</Text>
				<Action title="Refresh" subtle disabled={busy} onPress={reload}/>
			</View>
			{!board.teams.length && <Text style={meta}>Enter teams in this season before opening registration.</Text>}
			{board.teams.map(t=><View key={t.id} style={card}>
				<Text style={heading}>{t.name}</Text>
				<Text style={meta}>{t.rostered}{t.capacity===null?'':' / '+t.capacity} rostered · {t.waiting} in queue</Text>
				{board.readiness[t.id] && <View style={{gap:5}}>
					<Text style={meta}>{board.readiness[t.id].eligible} eligible · {board.readiness[t.id].unreviewed} unreviewed · {board.readiness[t.id].held} held</Text>
					<Text style={meta}>{board.readiness[t.id].missingWaivers} missing waivers · {board.readiness[t.id].unpaid} with fees due</Text>
				</View>}
				{board.queue.filter(a=>a.team===t.id).map(a=>
					<Pressable key={a.id} disabled={busy} accessibilityRole="button" style={{gap:5,borderTopWidth:1,borderColor:c.line,paddingVertical:12}}
						onPress={()=>{select(a);pick(a.matches.find(m=>m.linked && !m.rostered)?.id ?? (a.matches.length?'':'new'));move('review');}}>
						<Text style={[ui.body,{fontWeight:'700',color:c.action}]}>{a.place}. {a.name}</Text>
						<Text style={meta}>{a.waitlisted?'Waitlisted':a.place===1?'First in line':'In queue'}{a.outdated?' · Updated terms needed':''}</Text>
					</Pressable>)}
			</View>)}
		</> : screen==='settings' ? <>
			<View style={[ui.row,card]}>
				<Text style={[body,{flex:1}]}>Accept applications</Text>
				<Switch accessibilityLabel="Accept applications" value={open} onValueChange={toggle} disabled={busy}/>
			</View>
			<Text style={meta}>Anyone signed in with the link can apply. Closing disables the link and keeps existing applications for review.</Text>
			<LeagueInput label="Deadline (optional)" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" editable={!busy}/>
			<Text style={meta}>New dates close at the end of the selected day in this device’s time zone. Leave blank for no deadline.</Text>
			<Text style={heading}>Roster limits</Text>
			<Text style={meta}>Leave a team blank for unlimited spots. Requests reserve spots in order, including when staff add players.</Text>
			{board.teams.map(t=><LeagueInput key={t.id} label={t.name+' · '+t.rostered+' rostered'} value={limits[t.id]}
				editable={!busy} keyboardType="number-pad" placeholder="Unlimited" onChangeText={value=>setLimits({...limits,[t.id]:value})}/>)}
			{feedback}
			<Action title={busy?'Saving…':'Save settings'} disabled={busy || (open && !board.teams.length)} onPress={()=>submit(()=>{
				const ends=localDay(board.deadline)===date?board.deadline:deadline(date);
				return configure(leagueId,season.id,settings(board,open,ends,limits));
			},'Registration settings saved.')}/>
		</> : item && club && <>
			<Banner title={item.name} label={club.name}>
				<Text style={[ui.meta,{color:'#E2E9F2'}]}>Queue #{item.place} · {item.position || 'No position listed'}</Text>
			</Banner>
			{screen==='review' ? <>
				<Text style={meta}>Submitted {new Date(item.submitted).toLocaleString()}</Text>
				<Text style={body}>{item.outdated?'The player must review updated terms in My applications.':board.terms.wording?'Current waiver accepted':'No waiver required'}</Text>
				{(item.waitlisted || item.place>1) && <Text style={body}>{item.waitlisted?'Waiting for a roster spot.':'Review earlier players first.'}</Text>}
				{!item.waitlisted && item.place===1 && !item.outdated && <>
					<Text style={heading}>Player profile</Text>
					<Text style={meta}>Verify identity before linking a returning player. Linking preserves their previous records.</Text>
					{item.matches.filter(m=>!linked || m.linked).map(m=><Action key={m.id} title={m.label+(m.rostered?' · Already rostered':'')}
						disabled={m.rostered || busy} subtle={match!==m.id} onPress={()=>pick(m.id)}/>)}
					{!linked && <Action title="Create new profile" subtle={match!=='new'} onPress={()=>pick('new')}/>}
				</>}
				<Action title="Approve player" disabled={!ready || busy} onPress={()=>move('approve')}/>
				<Action title="Reject application" subtle disabled={busy} onPress={()=>move('reject')}/>
			</> : <>
				<Text style={body}>{screen==='approve'?'Add this player to '+club.name+' using '+(match==='new'?'a new profile':item.matches.find(m=>m.id===match)?.label)+'? New members receive the regular member role. Eligibility remains a separate decision.':'Decline this application permanently? The player cannot reapply this season.'}</Text>
				{feedback}
				<Action title={screen==='approve'?'Confirm approval':'Confirm rejection'} disabled={busy} onPress={()=>{
					const approve=screen==='approve';
					submit(()=>decide(leagueId,season.id,item,approve,approve?match:undefined),approve?'Player approved.':'Application declined.');
				}}/>
				<Action title="Cancel" disabled={busy} subtle onPress={back}/>
			</>}
		</>}
	</FormModal>;
}

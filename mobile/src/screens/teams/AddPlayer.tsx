import { PositionPicker } from './PositionPicker';
import { useAppSelector } from '../../redux/hooks';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { Check, ChevronRight } from 'lucide-react-native';
import type { Team } from '../../../types';
import { candidates, namesakes, register, searchPlayers, type Candidate, type Entry, type Scope } from '../../api/registration';
import { getSeasons, participatingTeams } from '../../api/seasons';
import { getTeams } from '../../api/teams';
import { Action, ui, usePalette } from '../../schedule/controls';
import { LeagueInput, useLeagueAction } from '../leagues/LeagueForm';
import { FormModal } from './Directory';
import { playerBody, validatePlayer, type Draft } from './playerDraft';

type Props = {
	scope: Scope; teamName: string; season: string; players: Entry[]; transfer?: Entry;
	close: () => void; saved: () => void;
};

export default function AddPlayer({ scope, teamName, season, players, transfer, close, saved }: Props) {
	const c = usePalette();
	const { busy, feedback, setError, run } = useLeagueAction();
	const [list, setList] = useState<Candidate[]>();
	const [teams, setTeams] = useState<Team[]>();
	const [failed, setFailed] = useState(false);
	const [attempt, setAttempt] = useState(0);
	const [returning, setReturning] = useState(true);
	const [person, setPerson] = useState<Candidate>();
	const [target, setTarget] = useState<Team>();
	const [query, setQuery] = useState('');
	const [limit, setLimit] = useState(12);
	const [confirmed, setConfirmed] = useState(false);
	const [review, setReview] = useState(false);
	const [draft, setDraft] = useState<Draft>({ firstName: '', lastName: '', jersey: transfer?.jerseyNumber?.toString() ?? '',
		position: transfer?.position ?? '' });
	const pending = useRef<{ key: string; id: string } | null>(null);
	const { leagueId, seasonId, teamId } = scope;
	const sport=useAppSelector(s=>s.leagues.leagues?.find(l=>l.id===leagueId)?.sport?.name);

	useEffect(() => {
		let current = true;
		async function load() {
			if (transfer) {
				const [all, seasons] = await Promise.all([getTeams(leagueId), getSeasons(leagueId)]);
				const result = participatingTeams(all, seasons.find(s => s.id === seasonId && s.active));
				if (current) setTeams(result.filter(t => t.id !== teamId));
			} else {
				const result = await candidates({ leagueId, seasonId, teamId });
				if (current) {
					setList(result);
					if (!result.length) setReturning(false);
				}
			}
		}
		load().catch(() => { if (current) setFailed(true); });
		return () => { current = false; };
	}, [leagueId, seasonId, teamId, transfer, attempt]);

	const selected = transfer ?? (returning ? person : undefined);
	const matches = namesakes(list ?? [],draft.firstName,draft.lastName);
	const results = searchPlayers(list ?? [],query);
	const name = selected ? selected.firstName + ' ' + selected.lastName : '';
	const ready = transfer ? !!target : !returning || !!person;

	function field(key: keyof Draft) {
		return { value: draft[key], editable: !busy, onChangeText: (text: string) => {
			setDraft(old => ({ ...old, [key]: text }));
			if (key === 'firstName' || key === 'lastName') setConfirmed(false);
			setError('');
		} };
	}
	function save() {
		if (!ready || busy) return;
		const values = selected ? { ...draft, firstName: selected.firstName, lastName: selected.lastName } : draft;
		const problem = validatePlayer(values, transfer ? [] : players);
		if (problem) return setError(problem);
		if (!selected && matches.length && !confirmed) return setError('Review the matching name before registering.');
		if (transfer && !review) { setReview(true); return; }
		const { jerseyNumber, position, firstName, lastName } = playerBody(values);
		const identity = selected ? { playerId: selected.playerId, fromEntryId: transfer?.entryId } :
			{ firstName, lastName, confirmNamesake: confirmed };
		const destination = target?.id ?? teamId;
		const key = JSON.stringify([destination, identity, jerseyNumber, position]);
		return run('register', async () => {
			if (pending.current?.key !== key) pending.current = {key, id: randomUUID()};
			await register({ ...scope, teamId: destination }, { requestId: pending.current.id, ...identity, jerseyNumber, position });
			saved();
		});
	}

	function candidate(p: Candidate) {
		const prior = [p.lastTeam,p.lastSeason,p.lastJersey == null ? null : '#' + p.lastJersey].filter(Boolean).join(' · ');
		return <Pressable key={p.playerId} accessibilityRole="button" disabled={!!p.currentTeamId || busy}
			onPress={() => { setPerson(p); setReturning(true); setError(''); }}
			style={[ui.row, { padding: 14, borderRadius: 14, backgroundColor: c.surface }]}>
			<View style={{flex: 1, gap: 5}}>
				<Text style={[ui.body, {color:c.text,fontWeight:'700'}]}>{p.firstName} {p.lastName}</Text>
				<Text style={[ui.meta, {color:c.muted}]}>{p.currentTeamId ? 'Registered · ' + p.currentTeam : prior || 'Available this season'}</Text>
			</View>
			{!p.currentTeamId && <ChevronRight size={19} color={c.action} />}
		</Pressable>;
	}

	return <FormModal title={transfer ? 'Transfer player' : 'Register player'} busy={busy} close={close}>
		<Text style={[ui.body, {color:c.muted}]}>{teamName} · {season}</Text>
		{failed ? <>
			<Text accessibilityRole="alert" style={[ui.body, {color:c.error}]}>Couldn’t load registration options. Check your connection or refresh the roster.</Text>
			<Action title="Try again" onPress={() => { setFailed(false); setAttempt(n => n+1); }} />
		</> : !list && !teams ? <ActivityIndicator accessibilityLabel="Loading registration" color={c.action} /> : <>
			{!transfer && <View style={[ui.wrap, {gap:6}]}>
				{[true,false].map(value => <Pressable key={String(value)} accessibilityRole="tab" accessibilityState={{selected:returning===value}}
					disabled={busy} onPress={() => { setReturning(value); setPerson(undefined); setConfirmed(false); setError(''); }}
					style={{flexGrow:1, padding:14, borderRadius:12, backgroundColor:returning===value?c.action:c.surface}}>
					<Text style={[ui.body, {textAlign:'center',fontWeight:'700',color:returning===value?c.label:c.text}]}>{value ? 'Returning' : 'New player'}</Text>
				</Pressable>)}
			</View>}
			{selected && <View style={{backgroundColor:'#151F2F', borderRadius:16,padding:18,gap:8}}>
				<Text style={[ui.kicker,{color:'#FFAD85'}]}>{transfer ? 'TRANSFER' : 'RETURNING PLAYER'}</Text>
				<Text style={[ui.title,{color:'white'}]}>{name}</Text>
				<Text style={[ui.body,{color:'#DFE8F5'}]}>{transfer ? teamName + (target ? ' → ' + target.name : '') :
					person?.lastTeam ? 'Previously ' + person.lastTeam + ' · ' + person.lastSeason : 'Existing league profile'}</Text>
			</View>}
			{transfer && !review && <>
				<Text style={[ui.heading,{color:c.text}]}>Destination team</Text>
				{!teams?.length && <Text style={[ui.body,{color:c.muted}]}>Enter another team in this season before transferring this player.</Text>}
				{teams?.map(t => <Pressable key={t.id} accessibilityRole="radio" accessibilityState={{checked:t.id===target?.id}}
					style={[ui.row,{padding:14,borderRadius:12,backgroundColor:c.surface}]} onPress={() => {setTarget(t);setError('');}}>
					<Text style={[ui.body,{color:c.text,flex:1}]}>{t.name}</Text>
					{t.id===target?.id && <Check color={c.action} size={20} />}
				</Pressable>)}
			</>}
			{!transfer && returning && !person && <>
				<LeagueInput label="Find a league player" placeholder="Name, previous team or season" value={query}
					onChangeText={text => {setQuery(text);setLimit(12);}} />
				{!results.length && <Text style={[ui.body,{color:c.muted}]}>No matching players. Choose New player to create a profile.</Text>}
				{results.slice(0,limit).map(candidate)}
				{results.length>limit && <Action title="Show more" subtle onPress={()=>setLimit(n=>n+12)} />}
			</>}
			{!transfer && !returning && <>
				<LeagueInput label="First name" maxLength={255} autoCapitalize="words" {...field('firstName')} />
				<LeagueInput label="Last name" maxLength={255} autoCapitalize="words" {...field('lastName')} />
				{!!matches.length && <>
					<Text style={[ui.body,{color:c.text}]}>This name already exists. Choose a returning player or confirm this is someone else.</Text>
					{matches.map(candidate)}
					<Pressable accessibilityRole="checkbox" accessibilityState={{checked:confirmed}} disabled={busy}
						style={[ui.row,{minHeight:48}]} onPress={()=>setConfirmed(!confirmed)}>
						<View style={{width:26,height:26,borderRadius:6,borderWidth:2,borderColor:c.action}}>{confirmed && <Check size={22} color={c.action} />}</View>
						<Text style={[ui.body,{color:c.text,flex:1}]}>This is a different person</Text>
					</Pressable>
				</>}
			</>}
			{ready && !review && <>
				<LeagueInput label="Jersey number (optional)" keyboardType="number-pad" placeholder="12" {...field('jersey')} />
				<PositionPicker sport={sport} value={draft.position} change={field('position').onChangeText} disabled={busy}/>
			</>}
			{review && <>
				<Text style={[ui.body,{color:c.text}]}>{draft.jersey.trim() ? '#' + draft.jersey.trim() : 'No jersey'} · {draft.position.trim() || 'No position'}</Text>
				<Text style={[ui.body,{color:c.muted}]}>This moves the player off {teamName} and onto {target?.name} for {season}. Previous seasons stay unchanged.</Text>
				<Action title="Edit transfer" subtle disabled={busy} onPress={()=>{setReview(false);setError('');}} />
			</>}
			{feedback}
			{ready && <Action title={busy ? 'Saving…' : transfer ? review ? 'Confirm transfer' : 'Review transfer' : 'Register player'}
				onPress={save} disabled={busy} />}
		</>}
	</FormModal>;
}

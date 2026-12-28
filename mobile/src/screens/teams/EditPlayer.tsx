import {useState} from 'react';
import {Text} from 'react-native';
import {editPlayer,type Entry,type Scope} from '../../api/registration';
import {Action,ui,usePalette} from '../../schedule/controls';
import {LeagueInput,useLeagueAction} from '../leagues/LeagueForm';
import {FormModal} from './Directory';
import {playerBody,validatePlayer} from './playerDraft';
import {PositionPicker} from './PositionPicker';

export default function EditPlayer({scope,player,players,admin,sport,close,saved,transfer}:{
	scope:Scope;player:Entry;players:Entry[];admin:boolean;sport?:string;close:()=>void;saved:()=>void;transfer:()=>void;
}) {
	const c=usePalette();
	const {busy,feedback,run,setError}=useLeagueAction();
	const [draft,set]=useState({firstName:player.firstName,lastName:player.lastName,
		jersey:player.jerseyNumber?.toString()??'',position:player.position??''});
	function field(key:keyof typeof draft) {
		return {value:draft[key],editable:!busy,onChangeText:(value:string)=>{set({...draft,[key]:value});setError('');}};
	}
	const rename=draft.firstName.trim()!==player.firstName || draft.lastName.trim()!==player.lastName;
	function save() {
		const problem=validatePlayer(draft,players.filter(p=>p.entryId!==player.entryId));
		if (problem) return setError(problem);
		void run('edit',async()=>{
			const {firstName,lastName,...placement}=playerBody(draft);
			await editPlayer(scope,player,admin && rename?{firstName,lastName,...placement}:placement);
			saved();
		});
	}
	return <FormModal title="Edit player" close={close} busy={busy}>
		{admin ? <>
			<LeagueInput label="First name" maxLength={255} {...field('firstName')}/>
			<LeagueInput label="Last name" maxLength={255} {...field('lastName')}/>
			<Text style={[ui.meta,{color:rename?c.action:c.muted}]}>Name corrections apply across this league’s seasons. The sign-in account stays unchanged.</Text>
		</> : <Text style={[ui.heading,{color:c.text}]}>{player.firstName} {player.lastName}</Text>}
		<LeagueInput label="Jersey number (optional)" keyboardType="number-pad" {...field('jersey')}/>
		<PositionPicker sport={sport} value={draft.position} change={field('position').onChangeText} disabled={busy}/>
		{feedback}
		<Action title={busy?'Saving…':'Save player'} onPress={save} disabled={busy}/>
		{admin && <Action title="Transfer player" subtle disabled={busy || rename || draft.position!==(player.position??'') ||
			draft.jersey!==(player.jerseyNumber?.toString()??'')} onPress={transfer}/>}
	</FormModal>;
}

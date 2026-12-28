import {useEffect,useState} from 'react';
import {Text} from 'react-native';
import {getActiveSeason} from '../../api/seasons';
import {seasonRules,type Rule} from '../../api/checks';
import {Action,ui,usePalette} from '../../schedule/controls';
import {RuleForm} from '../teams/CheckForms';
import {FormModal} from '../teams/Directory';

export function SeasonFees({leagueId,close}:{leagueId:string;close:()=>void}) {
	const c=usePalette();
	const [state,set]=useState<{seasonId:string;name:string;rule:Rule}>();
	const [attempt,retry]=useState(0);
	const [failed,fail]=useState(false);
	const [busy,lock]=useState(false);
	useEffect(()=>{
		let current=true;
		async function load() {
			const season=await getActiveSeason(leagueId);
			const {rules}=await seasonRules(leagueId,season.id);
			if (!rules?.length) throw Error();
			if (current) set({seasonId:season.id,name:season.name,rule:rules[rules.length-1]});
		}
		load().catch(()=>{if(current) fail(true);});
		return ()=>{current=false;};
	},[leagueId,attempt]);
	function reload(){set(undefined);fail(false);retry(n=>n+1);}
	return <FormModal title="Fees and waivers" busy={busy} close={close}>
		{state ? <>
			<Text style={[ui.heading,{color:c.text}]}>{state.name}</Text>
			<RuleForm scope={{leagueId,seasonId:state.seasonId}} rule={state.rule} saved={close} reload={reload} lock={lock}/>
		</> : failed ? <>
			<Text style={[ui.body,{color:c.error}]}>Couldn’t load the active season. Check access and connection.</Text>
			<Action title="Retry" onPress={reload}/>
		</> : <Text style={[ui.meta,{color:c.muted}]}>Loading active season…</Text>}
	</FormModal>;
}

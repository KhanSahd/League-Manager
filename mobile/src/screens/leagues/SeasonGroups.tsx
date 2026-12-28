import {useEffect,useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import type {Season,Team} from '../../../types';
import {categories,saveGroups,type Assignment,type Category} from '../../api/groups';
import {getActiveSeason} from '../../api/seasons';
import {getTeams} from '../../api/teams';
import {ApiError} from '../../api/client';
import {Action,ui,usePalette} from '../../schedule/controls';
import {Banner,FormModal} from '../teams/Directory';
import {LeagueInput,useLeagueAction} from './LeagueForm';

type Props={leagueId:string;close:()=>void};
const fields=Object.keys(categories) as Category[];
const plurals={division:'Divisions',conference:'Conferences',tier:'Tiers'};

export function SeasonGroups({leagueId,close}:Props) {
	const c=usePalette();
	const [data,set]=useState<{season:Season;teams:Team[]}>();
	const [rows,update]=useState<Assignment[]>([]);
	const [field,choose]=useState<Category>('division');
	const [attempt,retry]=useState(0);
	const [failed,fail]=useState(false);
	const [review,preview]=useState(false);
	const {busy,feedback,run,setError}=useLeagueAction();
	useEffect(()=>{
		let current=true;
		Promise.all([getActiveSeason(leagueId),getTeams(leagueId)]).then(([season,teams])=>{
			if (!current) return;
			if (!season.groups || season.groups.some(row=>!teams.find(t=>t.id===row.teamId))) throw Error();
			set({season,teams}); update(season.groups);
		}).catch(()=>{if(current) fail(true);});
		return ()=>{current=false;};
	},[leagueId,attempt]);

	function reload() {fail(false);set(undefined);preview(false);setError('');retry(n=>n+1);}
	function back() {if (review) {preview(false);setError('');} else close();}
	function label(row:Assignment) {return data?.teams.find(t=>t.id===row.teamId)?.name ?? '';}
	function assign(id:string,value:string) {
		update(rows.map(row=>row.teamId===id?{...row,[field]:value || null}:row));
	}
	const names=Array.from(new Set(rows.map(row=>row[field]?.trim()).filter((s):s is string=>!!s)));
	const clean=rows.map(row=>{
		const copy={...row};
		for(const key of fields) copy[key]=row[key]?.trim().replace(/ +/g,' ') || null;
		return copy;
	});
	const changes=clean.filter((row,i)=>fields.some(k=>row[k]!==data?.season.groups?.[i]?.[k]));
	const meta=[ui.meta,{color:c.muted}];
	const card={backgroundColor:c.surface,borderRadius:16,padding:14,gap:10};
	return <FormModal key={review?'review':'edit'} title={review?'Review groups':'Season groups'} close={back} busy={busy}>
		{!data ? failed ? <>
			<Text style={meta}>Couldn’t load season teams. Check your connection and access.</Text>
			<Action title="Reload" onPress={reload}/>
		</> : <Text style={meta}>Loading teams…</Text> : <>
			<Banner label={data.season.name} title={rows.length+' entered'}>
				<Text style={[ui.meta,{color:'#E2E9F2'}]}>Leave everything blank for one league table. Each category is optional.</Text>
			</Banner>
			{!rows.length ? <Text style={meta}>Add teams or choose returning teams in Teams → Season teams first.</Text>
			: review ? <>
				<Text style={meta}>Changed teams only. Group names appear on published season pages. Rankings include all games, even across groups.</Text>
				{changes.map(row=><View key={row.teamId} style={card}>
					<Text style={[ui.heading,{color:c.text}]}>{label(row)}</Text>
					{fields.map(k=><Text key={k} style={meta}>{categories[k]} · {row[k] || 'Unassigned'}</Text>)}
				</View>)}
				{feedback}
				{failed ? <Action title="Reload teams" onPress={reload}/> : <Action title={busy?'Saving…':'Save groups'} disabled={busy} onPress={()=>run('save',async()=>{
					try {await saveGroups(leagueId,data.season,clean);close();}
					catch(e) {
						if (e instanceof ApiError && [403,404,409].includes(e.status)) {
							fail(true); throw Error('Access, teams or assignments changed. Reload before saving.');
						}
						throw e;
					}
				})}/>}
				<Action title="Edit assignments" subtle disabled={busy} onPress={back}/>
			</> : <>
				<View style={ui.wrap}>{fields.map(key=><Pressable key={key} accessibilityRole="tab"
					accessibilityState={{selected:key===field}} onPress={()=>choose(key)}
					style={{paddingHorizontal:10,justifyContent:'center',minHeight:46,borderRadius:12,backgroundColor:key===field?c.action:c.surface}}>
					<Text style={[ui.meta,{fontWeight:'700',color:key===field?c.label:c.text}]}>{plurals[key]}</Text>
				</Pressable>)}</View>
				<Text style={meta}>Enter a label, then tap it under another team to group them together. Clear a field to remove an assignment.</Text>
				{rows.map(row=><View key={row.teamId} style={card}>
					<LeagueInput label={label(row)} value={row[field]??''} maxLength={48}
						placeholder="Unassigned"
						onChangeText={value=>assign(row.teamId,value)}/>
					{!!names.length && <View style={ui.wrap}>{names.filter(n=>n!==row[field]?.trim()).map(name=>
						<Pressable key={name} accessibilityRole="button" accessibilityLabel={'Assign '+label(row)+' to '+name}
							onPress={()=>assign(row.teamId,name)} style={{justifyContent:'center',minHeight:44,maxWidth:'100%'}}>
							<Text style={[ui.meta,{color:c.action,fontWeight:'700'}]}>{name}</Text>
						</Pressable>)}</View>}
				</View>)}
				<Action title="Review changes" disabled={!changes.length} onPress={()=>preview(true)}/>
			</>}
		</>}
	</FormModal>;
}

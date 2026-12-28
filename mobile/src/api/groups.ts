import {api} from './client';
import type {Season} from '../../types';
import type {Standing} from './standings';
import type {Game} from './games';

export const categories={division:'Division',conference:'Conference',tier:'Tier'};
export type Category=keyof typeof categories;
export type Assignment={teamId:string} & Record<Category,string|null>;
export type Group={name:string; members:Set<string>};

export function groupOptions(rows:Assignment[] = []):Group[] {
	const groups=new Map<string,Set<string>>();
	for (const field of Object.keys(categories) as Category[]) {
		for (const row of rows) {
			if (!row[field]) continue;
			const name=categories[field]+' · '+row[field];
			const ids=groups.get(name) ?? new Set<string>();
			ids.add(row.teamId);
			groups.set(name,ids);
		}
	}
	return Array.from(groups,([name,members])=>({name,members})).sort((a,b)=>a.name.localeCompare(b.name));
}
export function groupGamesFor(games:Game[],group?:Group) {
	return group?games.filter(g=>group.members.has(g.homeTeamId)||group.members.has(g.awayTeamId)):games;
}

// Filter the already ordered table, preserving ties and unranked teams.
export function groupRows(rows:Standing[],group?:Group) {
	if (!group) return rows;
	let rank:number|null=null;
	return rows.filter(row=>group.members.has(row.teamId)).map((row,index,list)=>{
		if (row.rank!==list[index-1]?.rank) rank=row.rank===null?null:index+1;
		return {...row,rank};
	});
}
export function saveGroups(leagueId:string,season:Season,groups:Assignment[]) {
	return api<Season>('/leagues/'+leagueId+'/seasons/'+season.id+'/groups',{
		method:'PUT',body:JSON.stringify({expected:season.groups,groups}),
	});
}

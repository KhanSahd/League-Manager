import { api, apiRoot } from './client';

export type Club = { id:string; name:string; rostered:number; capacity:number|null; waiting:number };
type Terms = { revision:number; fee:number; currency:string; wording:string };
export type Offer = { sport?:string; league:string; season:string; name:string; deadline:string|null; terms:Terms; teams:Club[] };
export type Mine = { id:string; league:string; season:string; team:string; status:'PENDING'|'WAITLISTED'|'WITHDRAWN'|'REJECTED'|'APPROVED';
	place:number; active:boolean; revision:number; updatedTerms:Terms|null };
export type Item = { id:string; team:string; name:string; position:string; submitted:string; revision:number; place:number;
	waitlisted:boolean; outdated:boolean; matches:{id:string;label:string;linked:boolean;rostered:boolean}[] };
export type Dashboard = {key:string|null;revision:number;deadline:string|null;open:boolean;terms:Terms;
	readiness:Record<string,{eligible:number;unreviewed:number;held:number;missingWaivers:number;unpaid:number}>;
	teams:Club[];queue:Item[];approved:number;rejected:number};

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function signupKey(input:string) {
	const text=input.trim();
	for (const prefix of ['leaguemanager://signup/',apiRoot()+'/signup#']) {
		if (text.startsWith(prefix) && uuid.test(text.slice(prefix.length))) return text.slice(prefix.length);
	}
	return '';
}
export function signupLink(key:string) {
	if (!uuid.test(key)) throw Error('Invalid registration link.');
	return apiRoot()+'/signup#'+key;
}
export function available(c:Club) {
	return c.capacity===null ? null : Math.max(0,c.capacity-c.rostered-c.waiting);
}
export function deadline(text:string) {
	if (!text.trim()) return null;
	const date=new Date(text+'T23:59:59.999');
	const parts=text.split('-').map(Number);
	if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || date.getFullYear()!==parts[0] ||
		date.getMonth()+1!==parts[1] || date.getDate()!==parts[2]) throw Error('Use a valid date in YYYY-MM-DD format.');
	return date.toISOString();
}
export function settings(board:Dashboard,open:boolean,ends:string|null,values:Record<string,string>) {
	const limits=board.teams.map(c=>{
		const value=values[c.id]?.trim() ?? '';
		if (value && (!/^[1-9]\d*$/.test(value) || Number(value)>2147483647 || Number(value)<c.rostered))
			throw Error('Check the roster limit for '+c.name+'.');
		return {team:c.id,capacity:value?Number(value):null};
	});
	return {expected:board.revision,open,deadline:ends,limits};
}
const mine='/registration/mine';
const path=(league:string,season:string)=>'/leagues/'+league+'/seasons/'+season+'/intake';
const put=(body:unknown)=>({method:'PUT',body:JSON.stringify(body)});
export const myApplications=()=>api<Mine[]>(mine);
export const offer=(key:string)=>api<Offer>('/registration/form',{method:'POST',body:JSON.stringify({key})});
export const apply=(key:string,team:string,position:string,ruleRevision:number,accepted:boolean)=>
	api<Mine[]>(mine,{method:'POST',body:JSON.stringify({key,team,position:position.trim(),ruleRevision,accepted})});
export const updateMine=(row:Mine,withdraw:boolean,accepted:boolean)=>api<Mine[]>(mine+'/'+row.id,
	put({expected:row.revision,withdraw,accepted,ruleRevision:row.updatedTerms?.revision}));
export const intake=(league:string,season:string)=>api<Dashboard>(path(league,season));
export const configure=(league:string,season:string,body:ReturnType<typeof settings>)=>api<Dashboard>(path(league,season),put(body));
export const decide=(league:string,season:string,row:Item,approve:boolean,playerId?:string)=>
	api<Dashboard>(path(league,season)+'/'+row.id,put({expected:row.revision,approve,playerId:playerId==='new'?null:playerId,confirmNew:playerId==='new'}));

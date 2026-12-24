const {test,afterEach} = require('node:test');
const assert = require('node:assert/strict');
const {preview,loadSnapshot} = require('../dist/tests/src/api/seasonShare');
const original = global.fetch;
global.__DEV__ = false;
process.env.EXPO_PUBLIC_API_URL = 'https://league.example/api';
afterEach(()=>{global.fetch=original;});
const now=Date.parse('2027-01-01T00:00:00Z');
const game={leagueId:'l',seasonId:'s',homeTeamId:'a',awayTeamId:'b',homeTeamName:'Waves',awayTeamName:'Stars',
	status:'SCHEDULED',timeZone:'America/Los_Angeles',venue:'East Gym',startsAt:new Date(now).toISOString(),id:'hidden-id'};
const data={league:'Harbour\nLeague',season:'Winter',now,games:[game]};
const opts={section:'Schedule',week:true,venues:false,team:''};

test('upcoming window is half-open and uses venue time with location hidden by default',()=>{
	const future={...game,homeTeamName:'Later',startsAt:new Date(now+7*86400000).toISOString()};
	const past={...game,homeTeamName:'Earlier',startsAt:new Date(now-1).toISOString()};
	const input={...data,games:[future,past,game]};
	const message=preview(input,opts);
	assert.match(message,/Harbour League · Winter/);
	assert.match(message,/Dec 31, 2026.*4:00 PM/);
	assert.doesNotMatch(message,/Gym|Later|Earlier|hidden-id/);
	assert.match(preview(input,{...opts,week:false,venues:true}),/East Gym[\s\S]+Later/);
});
test('team filter keeps cancellations labelled and excludes private reasons, scores and venue',()=>{
	const cancelled={...game,status:'CANCELLED',cancellationReason:'Private'};
	const input={...data,games:[cancelled,{...game,awayTeamId:'c',awayTeamName:'Other'}]};
	const message=preview(input,{...opts,team:'b',venues:true});
	assert.match(message,/CANCELLED · Waves vs Stars/);
	assert.doesNotMatch(message,/Private|Gym|Other/);
	assert.equal(preview(input,{...opts,team:'missing'}),'');
});
test('results share only current final scores and no audit fields',()=>{
	const input={...data,games:[game,{...game,status:'FINAL',homeScore:0,awayScore:9,correctionReason:'Private'}]};
	const text=preview(input,{...opts,section:'Results',venues:true});
	assert.match(text,/Waves 0–9 Stars/);
	assert.doesNotMatch(text,/Private|vs|East Gym|hidden-id/);
});
test('standings preserve shared ranks and distinguish unplayed teams',()=>{
	const t={name:'Waves',rank:1,wins:1,losses:0,winPercentage:1,differential:9,teamId:'hidden-id'};
	const input={...data,table:{teams:[t,{...t,name:'Stars'},{name:'West',rank:null}]}};
	const text=preview(input,{...opts,section:'Standings'});
	assert.match(text,/1\. Waves · 1–0 · 1.000 · \+9/);
	assert.match(text,/1\. Stars/);
	assert.match(text,/West · No games played/);
	assert.doesNotMatch(text,/hidden-id/);
});
test('rechecks manager role and exact league and season on every preview',async()=>{
	let role='ADMIN';
	global.fetch=async url=>{
		if(url.endsWith('/mine'))return Response.json([{id:'l',role,name:'League'}]);
		if(url.endsWith('/seasons'))return Response.json([{id:'s',name:'Season'}]);
		assert.ok(url.endsWith('/leagues/l/seasons/s/games'));
		return Response.json([game,{...game,leagueId:'other'},{...game,seasonId:'other'}]);
	};
	assert.equal((await loadSnapshot('l','s','Schedule')).games.length,1);
	assert.equal(await loadSnapshot('other','s','Schedule'),null);
	assert.equal(await loadSnapshot('l','other','Schedule'),null);
	role='MEMBER';
	assert.equal(await loadSnapshot('l','s','Schedule'),null);
});

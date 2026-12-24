const { test } = require('node:test');
const assert = require('node:assert/strict');
const { publication, publicLink, verifiedLink } = require('../dist/tests/src/api/publication');
global.__DEV__=false;
process.env.EXPO_PUBLIC_API_URL='https://example.com/proxy/api/';
const live={key:'af15aa12-10ba-4a57-8e21-b33da2dea171',revision:1};
test('share URL keeps the key in a fragment and respects a configured path prefix',()=>{
	const link=new URL(publicLink(live));
	assert.equal(link.pathname,'/proxy/api/watch');
	assert.equal(link.search,'');
	assert.equal(link.hash,'#'+live.key);
	assert.equal(publicLink({key:null}),null);
	assert.equal(publicLink({key:'bad/value'}),null);
});
test('changes target exactly one season and carry its reviewed version',async t=>{
	const calls=[];
	t.mock.method(global,'fetch',async(url,opts)=>{
		calls.push([url,opts.method,JSON.parse(opts.body)]);
		return Response.json(live);
	});
	for (const published of [true,false]) await publication('l','s',{expected:+!published,published});
	const url='https://example.com/proxy/api/leagues/l/seasons/s/publication';
	assert.deepEqual(calls,[[url,'PUT',{expected:0,published:true}],[url,'PUT',{expected:1,published:false}]]);
});
test('revocation, replacement and access loss stop a pending share',async t=>{
	let state=live;
	t.mock.method(global,'fetch',async()=>state ? Response.json(state) : new Response(null,{status:403}));
	assert.equal(await verifiedLink('l','s',live),publicLink(live));
	state={revision:2,key:null};
	assert.equal(await verifiedLink('l','s',live),null);
	state={...live,key:'other'};
	assert.equal(await verifiedLink('l','s',live),null);
	state=null;
	await assert.rejects(verifiedLink('l','s',live),e=>e.status===403);
});

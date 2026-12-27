import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestGet as ecb} from '../functions/api/ecb-rates.js';
import {onRequestGet as chargers} from '../functions/api/nabijacky.js';
import {onRequestGet as rpo} from '../functions/api/rpo.js';
import {onRequestGet as indicators} from '../functions/api/ukazovatele.js';

async function withFetch(handler, fn) {
  const original=globalThis.fetch;
  globalThis.fetch=handler;
  try { await fn(); } finally { globalThis.fetch=original; }
}
const request=(path)=>new Request('https://vsetko24.sk'+path);

test('ECB: four supported currencies, parsed rates and latest date',async()=>{
  const seen=[];
  await withFetch(async url=>{
    seen.push(String(url));
    return new Response('TIME_PERIOD,OBS_VALUE\n2026-10-23,1.1\n2026-10-26,1.2\n',{status:200});
  },async()=>{
    const res=await ecb({request:request('/api/ecb-rates'),env:{}});
    assert.equal(res.status,200);
    const body=await res.json();
    assert.deepEqual(body.rates.map(x=>x.currency),['USD','CZK','GBP','PLN']);
    assert.ok(body.rates.every(x=>x.date==='2026-10-26'&&x.rate===1.2));
    assert.equal(seen.length,4);
    assert.ok(seen.every(url=>url.startsWith('https://data-api.ecb.europa.eu/')));
  });
});
test('ECB: unavailable upstream returns safe 503',async()=>{
  await withFetch(async()=>new Response('down',{status:503}),async()=>{
    const res=await ecb({request:request('/api/ecb-rates'),env:{}});
    assert.equal(res.status,503);
    assert.equal(res.headers.get('Cache-Control'),'no-store');
  });
});
test('Chargers: missing secret and invalid coordinates rejected without upstream calls',async()=>{
  await withFetch(async()=>{throw Error('should not fetch')},async()=>{
    assert.equal((await chargers({request:request('/api/nabijacky'),env:{}})).status,503);
    assert.equal((await chargers({request:request('/api/nabijacky?lat=99&lon=17&distance=30'),env:{OPENCHARGEMAP_API_KEY:'test'}})).status,400);
  });
});
test('Chargers: valid upstream stations normalized and invalid locations discarded',async()=>{
  await withFetch(async url=>{
    assert.ok(String(url).startsWith('https://api.openchargemap.io/v3/poi/'));
    return Response.json([
      {ID:1,AddressInfo:{Title:'Test station',Latitude:48.15,Longitude:17.11,Town:'Bratislava'},Connections:[{ConnectionType:{Title:'CCS'},PowerKW:150,CurrentType:{Title:'DC'}}]},
      {ID:2,AddressInfo:{Title:'Invalid',Latitude:0,Longitude:0}}
    ]);
  },async()=>{
    const res=await chargers({request:request('/api/nabijacky?lat=48.15&lon=17.11&distance=30'),env:{OPENCHARGEMAP_API_KEY:'test'}});
    const body=await res.json();
    assert.equal(res.status,200);
    assert.equal(body.count,1);
    assert.equal(body.stations[0].connections[0].isDc,true);
  });
});
test('RPO: invalid IČO rejected before fetching',async()=>{
  await withFetch(async()=>{throw Error('should not fetch')},async()=>{
    assert.equal((await rpo({request:request('/api/rpo?ico=123')})).status,400);
  });
});
test('RPO: only exact matching IČO is returned',async()=>{
  await withFetch(async()=>Response.json({results:[
    {identifier:'31333532',fullName:'Matching company'},
    {identifier:'99999999',fullName:'Other company'}
  ]}),async()=>{
    const res=await rpo({request:request('/api/rpo?ico=31333532')});
    const body=await res.json();
    assert.equal(res.status,200);
    assert.equal(body.count,1);
    assert.equal(body.results[0].name,'Matching company');
  });
});
test('World Bank: three latest non-null indicators and year labels',async()=>{
  await withFetch(async()=>Response.json([{},[
    {value:null,date:'2026'},{value:123,date:'2025'},{value:100,date:'2024'}
  ]]),async()=>{
    const res=await indicators();
    const body=await res.json();
    assert.equal(res.status,200);
    assert.equal(body.indicators.length,3);
    assert.ok(body.indicators.every(x=>x.value===123&&x.year==='2025'));
  });
});
test('World Bank: upstream error returns 503',async()=>{
  await withFetch(async()=>new Response('',{status:500}),async()=>{
    assert.equal((await indicators()).status,503);
  });
});

test('RPO: slow but successful upstream response is accepted',async()=>{
  await withFetch(async(_url,options)=>{
    assert.equal(options.signal.aborted,false);
    return Response.json({results:[{identifier:'31333532',name:'Test company'}]});
  },async()=>{
    const res=await rpo({request:request('/api/rpo?ico=31333532')});
    assert.equal(res.status,200);
    assert.equal((await res.json()).count,1);
  });
});

test('RPO: transient upstream 503 is retried once and recovered',async()=>{
 let calls=0;
 await withFetch(async()=>{
  calls++;
  return calls===1?new Response('',{status:503}):Response.json({results:[{identifier:'31333532',fullName:'Recovered company'}]});
 },async()=>{
  const res=await rpo({request:request('/api/rpo?ico=31333532')});
  assert.equal(res.status,200);
  assert.equal((await res.json()).results[0].name,'Recovered company');
  assert.equal(calls,2);
 });
});
test('RPO: persistent upstream errors return safe 503 after two attempts',async()=>{
 let calls=0;
 await withFetch(async()=>{calls++;return new Response('',{status:503});},async()=>{
  const res=await rpo({request:request('/api/rpo?ico=31333532')});
  assert.equal(res.status,503);
  assert.equal(res.headers.get('Cache-Control'),'no-store');
  assert.equal(calls,2);
  assert.equal((await res.json()).upstreamStatus,503,'Upstream failure status must be available for diagnostics');
 });
});

test('RPO: unexpected upstream response is not reported as zero companies',async()=>{
 for(const payload of [{message:'maintenance'},{data:[{identifier:'31333532'}]},null]){
  await withFetch(async()=>Response.json(payload),async()=>{
   const res=await rpo({request:request('/api/rpo?ico=31333532')});
   assert.equal(res.status,502);
   assert.equal(res.headers.get('Cache-Control'),'no-store');
   assert.match((await res.json()).error,/neočakávanú odpoveď/);
  });
 }
});
test('RPO: malformed records are rejected rather than silently skipped',async()=>{
 await withFetch(async()=>Response.json({results:[null]}),async()=>{
  const res=await rpo({request:request('/api/rpo?ico=31333532')});
  assert.equal(res.status,502);
 });
});

test('RPO: official timed identifiers and names are parsed correctly',async()=>{
 await withFetch(async()=>Response.json({results:[
  {id:123,identifiers:[{value:'31333532',validFrom:'1992-01-01'}],fullNames:[{value:'Starý názov',validTo:'2020-01-01'},{value:'ESET, spol. s r.o.',validFrom:'2020-01-02'}]},
  {id:124,identifiers:[{value:'99999999'}],fullNames:[{value:'Iná firma'}]}
 ]}),async()=>{
  const res=await rpo({request:request('/api/rpo?ico=31333532')});
  assert.equal(res.status,200);
  const body=await res.json();
  assert.equal(body.count,1);
  assert.deepEqual(body.results[0],{identifier:'31333532',name:'ESET, spol. s r.o.',id:123});
 });
});

test('RPO: empty but valid results remain a legitimate empty search',async()=>{
 await withFetch(async()=>Response.json({results:[]}),async()=>{
  const res=await rpo({request:request('/api/rpo?ico=31333532')});
  assert.equal(res.status,200);
  const body=await res.json();
  assert.equal(body.count,0);
  assert.deepEqual(body.results,[]);
 });
});
test('RPO: alternate items envelope and expired historical name are supported',async()=>{
 await withFetch(async()=>Response.json({items:[
  {identifiers:[{value:'31333532'}],fullNames:[{value:'Historic',validTo:'2020-01-01'},{value:'Current'}]},
  {identifiers:[{value:'00000000'}],fullNames:[{value:'Other'}]}
 ]}),async()=>{
  const res=await rpo({request:request('/api/rpo?ico=31333532')});
  assert.equal(res.status,200);
  const body=await res.json();
  assert.equal(body.count,1);
  assert.equal(body.results[0].name,'Current');
 });
});

test('RPO: successful lookup is cached and upstream outage returns explicitly stale data with HTTP 503',async()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'caches');
 const stored=new Map();
 const cache={
  match:async key=>stored.get(key.url)?.clone(),
  put:async(key,response)=>{stored.set(key.url,response.clone());}
 };
 Object.defineProperty(globalThis,'caches',{value:{default:cache},configurable:true});
 let available=true;
 try{
  await withFetch(async()=>available?Response.json({results:[{identifier:'31333532',name:'Verified company'}]}):new Response('',{status:503}),async()=>{
   const live=await rpo({request:request('/api/rpo?ico=31333532')});
   assert.equal(live.status,200);
   assert.equal(stored.size,1);
   const originalData=await live.json();
   available=false;
   const fallback=await rpo({request:request('/api/rpo?ico=31333532')});
   assert.equal(fallback.status,503,'Outage must remain visible to health monitoring');
   assert.equal(fallback.headers.get('Cache-Control'),'no-store');
   const body=await fallback.json();
   assert.equal(body.stale,true);
   assert.equal(body.checkedAt,originalData.checkedAt,'Original verification time must be preserved');
   assert.equal(body.results[0].name,'Verified company');
   assert.match(body.note,/aktuálnosť sa teraz nedá potvrdiť/);
  });
 }finally{
  if(original)Object.defineProperty(globalThis,'caches',original);
  else delete globalThis.caches;
 }
});
test('RPO: expired or unrelated cached data never masks upstream outage',async()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'caches');
 const payloads=[
  {ico:'31333532',checkedAt:'2020-01-01T00:00:00.000Z',results:[{identifier:'31333532',name:'Old'}]},
  {ico:'99999999',checkedAt:new Date().toISOString(),results:[{identifier:'99999999',name:'Other'}]},
  {ico:'31333532',checkedAt:new Date().toISOString(),results:[]}
 ];
 try{
  for(const payload of payloads){
   Object.defineProperty(globalThis,'caches',{value:{default:{match:async()=>Response.json(payload)}},configurable:true});
   await withFetch(async()=>new Response('',{status:503}),async()=>{
    const res=await rpo({request:request('/api/rpo?ico=31333532')});
    assert.equal(res.status,503);
    assert.equal((await res.json()).stale,undefined);
   });
  }
 }finally{
  if(original)Object.defineProperty(globalThis,'caches',original);
  else delete globalThis.caches;
 }
});

test('RPO: upstream timeout is reported as a safe diagnostic type',async()=>{
 await withFetch(async()=>{throw new DOMException('timeout','TimeoutError');},async()=>{
  const res=await rpo({request:request('/api/rpo?ico=31333532')});
  assert.equal(res.status,503);
  const body=await res.json();
  assert.equal(body.upstreamFailureType,'TimeoutError');
  assert.equal(body.upstreamStatus,undefined);
 });
});

test('RPO: final timeout replaces an earlier HTTP error in outage diagnostics',async()=>{
 let calls=0;
 await withFetch(async()=>{
  calls++;
  if(calls===1)return new Response('',{status:429});
  throw new DOMException('timeout','TimeoutError');
 },async()=>{
  const res=await rpo({request:request('/api/rpo?ico=31333532')});
  assert.equal(res.status,503);
  const body=await res.json();
  assert.equal(calls,2);
  assert.equal(body.upstreamFailureType,'TimeoutError');
  assert.equal(body.upstreamStatus,undefined,'Earlier HTTP 429 must not mask final timeout');
 });
});

test('RPO: final HTTP error replaces an earlier timeout in outage diagnostics',async()=>{
 let calls=0;
 await withFetch(async()=>{
  calls++;
  if(calls===1)throw new DOMException('timeout','TimeoutError');
  return new Response('',{status:429});
 },async()=>{
  const res=await rpo({request:request('/api/rpo?ico=31333532')});
  assert.equal(res.status,503);
  const body=await res.json();
  assert.equal(calls,2);
  assert.equal(body.upstreamStatus,429);
  assert.equal(body.upstreamFailureType,undefined,'Earlier timeout must not mask final HTTP 429');
 });
});

test('RPO: matching records with missing names are rejected and never cached',async()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'caches');
 let cacheWrites=0;
 Object.defineProperty(globalThis,'caches',{value:{default:{put:async()=>{cacheWrites++;}}},configurable:true});
 const malformed=[
  {identifier:'31333532'},
  {identifier:'31333532',name:'   '},
  {identifiers:[{value:'31333532'}],fullNames:[{value:'  '}]}
 ];
 try{
  for(const record of malformed){
   await withFetch(async()=>Response.json({results:[record]}),async()=>{
    const res=await rpo({request:request('/api/rpo?ico=31333532')});
    assert.equal(res.status,502);
    assert.equal(res.headers.get('Cache-Control'),'no-store');
    assert.match((await res.json()).error,/neúplné údaje/);
   });
  }
  assert.equal(cacheWrites,0,'Incomplete RPO records must not be cached');
 }finally{
  if(original)Object.defineProperty(globalThis,'caches',original);
  else delete globalThis.caches;
 }
});

test('RPO: future-dated name is not chosen ahead of the currently valid name',async()=>{
 await withFetch(async()=>Response.json({results:[{
  identifier:'31333532',
  fullNames:[
   {value:'Budúci názov',validFrom:'2999-01-01'},
   {value:'Aktuálny názov',validFrom:'2020-01-01'}
  ]
 }]}),async()=>{
  const res=await rpo({request:request('/api/rpo?ico=31333532')});
  assert.equal(res.status,200);
  assert.equal((await res.json()).results[0].name,'Aktuálny názov');
 });
});

test('RPO: historical-only and future-only names are rejected without caching',async()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'caches');
 let writes=0;
 Object.defineProperty(globalThis,'caches',{value:{default:{put:async()=>{writes++;}}},configurable:true});
 try{
  for(const name of [
   {value:'Historický názov',validTo:'2020-01-01'},
   {value:'Budúci názov',validFrom:'2999-01-01'},
   {value:'Neplatný dátum',validFrom:'unknown'}
  ]){
   await withFetch(async()=>Response.json({results:[{identifier:'31333532',fullNames:[name]}]}),async()=>{
    const res=await rpo({request:request('/api/rpo?ico=31333532')});
    assert.equal(res.status,502);
    assert.equal(res.headers.get('Cache-Control'),'no-store');
    assert.match((await res.json()).error,/neúplné údaje/);
   });
  }
  assert.equal(writes,0,'Invalid names must never be stored in the edge cache');
 }finally{
  if(original)Object.defineProperty(globalThis,'caches',original);
  else delete globalThis.caches;
 }
});

test('RPO: bounded active and undated official names remain valid',async()=>{
 for(const name of [
  {value:'Časovo platný názov',validFrom:'2020-01-01',validTo:'2999-12-31'},
  {value:'Názov bez dátumov'}
 ]){
  await withFetch(async()=>Response.json({results:[{identifier:'31333532',fullNames:[name]}]}),async()=>{
   const res=await rpo({request:request('/api/rpo?ico=31333532')});
   assert.equal(res.status,200);
   assert.equal((await res.json()).results[0].name,name.value);
  });
 }
});

test('RPO: impossible calendar dates are rejected and never cached',async()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'caches');
 let writes=0;
 Object.defineProperty(globalThis,'caches',{value:{default:{put:async()=>{writes++;}}},configurable:true});
 try{
  for(const period of [
   {validFrom:'2026-02-31'},
   {validFrom:'2025-02-29'},
   {validFrom:'2026-04-31'},
   {validTo:'2026-02-31'}
  ]){
   await withFetch(async()=>Response.json({results:[{
    identifier:'31333532',fullNames:[{value:'Neoveriteľný názov',...period}]
   }]}),async()=>{
    const res=await rpo({request:request('/api/rpo?ico=31333532')});
    assert.equal(res.status,502,JSON.stringify(period));
    assert.equal(res.headers.get('Cache-Control'),'no-store');
   });
  }
  assert.equal(writes,0,'Invalid calendar dates must never enter the RPO edge cache');
 }finally{
  if(original)Object.defineProperty(globalThis,'caches',original);
  else delete globalThis.caches;
 }
});

test('RPO: valid leap day and ISO timestamps remain supported',async()=>{
 for(const period of [
  {validFrom:'2024-02-29',validTo:'2999-12-31'},
  {validFrom:'2024-02-29T09:30:00+01:00',validTo:'2999-12-31T23:59:59Z'}
 ]){
  await withFetch(async()=>Response.json({results:[{
   identifier:'31333532',fullNames:[{value:'Platný názov',...period}]
  }]}),async()=>{
   const res=await rpo({request:request('/api/rpo?ico=31333532')});
   assert.equal(res.status,200,JSON.stringify(period));
   assert.equal((await res.json()).results[0].name,'Platný názov');
  });
 }
});

test('RPO: expired and future fullNames cannot be bypassed by unverified legacy name fields',async()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'caches');
 let writes=0;
 Object.defineProperty(globalThis,'caches',{value:{default:{put:async()=>{writes++;}}},configurable:true});
 try{
  for(const record of [
   {identifier:'31333532',fullNames:[{value:'Historický názov',validTo:'2020-01-01'}],fullName:'Historický názov'},
   {identifier:'31333532',fullNames:[{value:'Budúci názov',validFrom:'2999-01-01'}],name:'Budúci názov'},
   {identifier:'31333532',fullNames:[{value:'Neplatný názov',validFrom:'2026-02-31'}],businessName:'Neplatný názov'}
  ]){
   await withFetch(async()=>Response.json({results:[record]}),async()=>{
    const res=await rpo({request:request('/api/rpo?ico=31333532')});
    assert.equal(res.status,502,JSON.stringify(record));
    assert.equal(res.headers.get('Cache-Control'),'no-store');
    assert.match((await res.json()).error,/neúplné údaje/);
   });
  }
  assert.equal(writes,0,'Unverified legacy fallback names must never enter cache');
 }finally{
  if(original)Object.defineProperty(globalThis,'caches',original);
  else delete globalThis.caches;
 }
});

test('RPO: legacy name fields still work when official fullNames history is absent or empty',async()=>{
 for(const record of [
  {identifier:'31333532',fullName:'Firma bez histórie'},
  {identifier:'31333532',fullNames:[],name:'Firma s prázdnou históriou'},
  {identifier:'31333532',fullNames:[],businessName:'Firma s alternatívnym názvom'}
 ]){
  await withFetch(async()=>Response.json({results:[record]}),async()=>{
   const res=await rpo({request:request('/api/rpo?ico=31333532')});
   assert.equal(res.status,200,JSON.stringify(record));
   const body=await res.json();
   assert.equal(body.count,1);
   assert.ok(body.results[0].name);
  });
 }
});

test('RPO: expired, future and invalid official identifiers cannot match through legacy fields',async()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'caches');
 let writes=0;
 Object.defineProperty(globalThis,'caches',{value:{default:{put:async()=>{writes++;}}},configurable:true});
 try{
  for(const period of [
   {validTo:'2020-01-01'},
   {validFrom:'2999-01-01'},
   {validFrom:'2026-02-31'},
   {validTo:'2025-02-29'}
  ]){
   await withFetch(async()=>Response.json({results:[{
    identifier:'31333532',
    identifiers:[{value:'31333532',...period}],
    fullNames:[{value:'Historická spoločnosť'}]
   }]}),async()=>{
    const res=await rpo({request:request('/api/rpo?ico=31333532')});
    assert.equal(res.status,200,JSON.stringify(period));
    assert.equal((await res.json()).count,0,'Noncurrent official identifier must not match');
   });
  }
  assert.equal(writes,0,'Unverified identifier matches must never enter edge cache');
 }finally{
  if(original)Object.defineProperty(globalThis,'caches',original);
  else delete globalThis.caches;
 }
});

test('RPO: current, undated and leap-day official identifiers remain searchable',async()=>{
 for(const identifiers of [
  [{value:'31333532',validFrom:'2024-02-29',validTo:'2999-12-31'}],
  [{value:'31333532'}],
  [{value:'31333532',validTo:'2020-01-01'},{value:'31333532',validFrom:'2020-01-02'}]
 ]){
  await withFetch(async()=>Response.json({results:[{
   identifiers,fullNames:[{value:'Aktuálna spoločnosť'}]
  }]}),async()=>{
   const res=await rpo({request:request('/api/rpo?ico=31333532')});
   assert.equal(res.status,200,JSON.stringify(identifiers));
   const body=await res.json();
   assert.equal(body.count,1);
   assert.equal(body.results[0].name,'Aktuálna spoločnosť');
  });
 }
});

test('RPO: legacy identifier is supported when no official matching identifier exists',async()=>{
 await withFetch(async()=>Response.json({results:[{
  identifier:'31333532',
  identifiers:[{value:'99999999',validTo:'2020-01-01'}],
  name:'Legacy company'
 }]}),async()=>{
  const res=await rpo({request:request('/api/rpo?ico=31333532')});
  assert.equal(res.status,200);
  assert.equal((await res.json()).count,1);
 });
});

test('RPO: HTTP 403 is not retried and remains a visible upstream outage',async()=>{
 let calls=0;
 await withFetch(async()=>{
  calls++;
  return new Response('',{status:403});
 },async()=>{
  const res=await rpo({request:request('/api/rpo?ico=31333532')});
  assert.equal(res.status,503);
  assert.equal(res.headers.get('Cache-Control'),'no-store');
  const body=await res.json();
  assert.equal(body.upstreamStatus,403);
  assert.match(body.error,/nedostupný/);
 });
 assert.equal(calls,1,'Forbidden responses must not trigger a second request to the registry');
});

test('RPO: HTTP 429 remains retryable and can recover on the second attempt',async()=>{
 let calls=0;
 await withFetch(async()=>{
  calls++;
  return calls===1?new Response('',{status:429}):Response.json({results:[{identifier:'31333532',fullName:'Recovered after throttling'}]});
 },async()=>{
  const res=await rpo({request:request('/api/rpo?ico=31333532')});
  assert.equal(res.status,200);
  const body=await res.json();
  assert.equal(body.results[0].name,'Recovered after throttling');
 });
 assert.equal(calls,2,'Throttling should keep the bounded retry behavior');
});

test('crawlers cannot spend the shared AI allowance', async () => {
  const { onRequest } = await import('../functions/api/_middleware.js');
  const status = async (route, ua) => (await onRequest({
    request: new Request(`https://vsetko24.sk/api/${route}`, { headers: { 'user-agent': ua } }),
    next: () => new Response('ok'),
  })).status;
  assert.equal(await status('assistant', 'Chrome/159.0 (compatible; meta-webindexer/1.1)'), 403);
  assert.equal(await status('assistant', 'Mozilla/5.0 (Linux; Android 13; CUBOT P80) Chrome/159.0'), 200);
  assert.equal(await status('assistant', 'VSETKO24-production-health-check'), 200);
  assert.equal(await status('ecb-rates', 'Googlebot/2.1'), 200);
});

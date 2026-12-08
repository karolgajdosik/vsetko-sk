import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestGet as ecb} from '../functions/api/ecb-rates.js';
import {onRequestGet as indicators} from '../functions/api/ukazovatele.js';
import {classifyApiResponse,summarizeResults} from '../scripts/production-api-health-utils.mjs';

const request=path=>new Request('https://vsetko24.sk'+path);
const ecbCsv='TIME_PERIOD,OBS_VALUE\n2026-12-04,1.05\n';
const wbJson=()=>Response.json([{},[{value:5.4e6,date:'2025'}]]);

async function withEnv({fetchImpl,cache},fn){
 const originalFetch=globalThis.fetch;
 const originalCaches=Object.getOwnPropertyDescriptor(globalThis,'caches');
 globalThis.fetch=fetchImpl;
 if(cache)Object.defineProperty(globalThis,'caches',{value:{default:cache},configurable:true});
 try{await fn();}finally{
  globalThis.fetch=originalFetch;
  if(originalCaches)Object.defineProperty(globalThis,'caches',originalCaches);else delete globalThis.caches;
 }
}
function memoryCache(){
 const stored=new Map();
 return {stored,match:async key=>stored.get(key.url)?.clone(),put:async(key,response)=>{stored.set(key.url,response.clone());}};
}
// Make cached data look older than the fresh window so the handler goes upstream again.
async function ageCache(cache,ms){
 for(const [url,response] of cache.stored){
  const data=await response.clone().json();
  data.checkedAt=new Date(Date.parse(data.checkedAt)-ms).toISOString();
  cache.stored.set(url,Response.json(data));
 }
}

test('ECB: transient upstream timeout is retried and recovers',async()=>{
 let calls=0;
 await withEnv({fetchImpl:async()=>{calls++;if(calls===1)throw new DOMException('slow','TimeoutError');return new Response(ecbCsv);}},async()=>{
  const res=await ecb({request:request('/api/ecb-rates')});
  assert.equal(res.status,200);
  assert.equal((await res.json()).rates.length,4);
  assert.equal(calls,5);
 });
});

test('ECB: outage without cache returns 503 with upstream diagnostics',async()=>{
 await withEnv({fetchImpl:async()=>new Response('down',{status:503})},async()=>{
  const res=await ecb({request:request('/api/ecb-rates')});
  assert.equal(res.status,503);
  const body=await res.json();
  assert.equal(body.upstreamStatus,503);
  assert.ok(!('rates' in body),'Never invent rates');
 });
 await withEnv({fetchImpl:async()=>{throw new DOMException('slow','TimeoutError');}},async()=>{
  const body=await (await ecb({request:request('/api/ecb-rates')})).json();
  assert.equal(body.upstreamFailureType,'TimeoutError');
 });
});

test('ECB: malformed upstream data is an upstream failure, not silently accepted',async()=>{
 await withEnv({fetchImpl:async()=>new Response('<html>maintenance</html>')},async()=>{
  const res=await ecb({request:request('/api/ecb-rates')});
  assert.equal(res.status,503);
  assert.equal((await res.json()).upstreamFailureType,'InvalidResponse');
 });
});

test('ECB: recent verified copy is served without calling upstream; outage serves stale data',async()=>{
 const cache=memoryCache();
 let available=true,calls=0;
 await withEnv({cache,fetchImpl:async()=>{calls++;return available?new Response(ecbCsv):new Response('',{status:503});}},async()=>{
  const live=await ecb({request:request('/api/ecb-rates')});
  assert.equal(live.status,200);
  const original=await live.json();
  assert.equal(calls,4);
  const cached=await ecb({request:request('/api/ecb-rates')});
  assert.equal(calls,4,'Fresh cache must not hit ECB');
  assert.equal((await cached.json()).checkedAt,original.checkedAt);

  await ageCache(cache,60*60*1000);
  available=false;
  const fallback=await ecb({request:request('/api/ecb-rates')});
  assert.equal(fallback.status,200);
  assert.equal(fallback.headers.get('Cache-Control'),'no-store');
  const body=await fallback.json();
  assert.equal(body.stale,true);
  assert.equal(body.upstreamStatus,503);
  assert.equal(body.rates[0].date,'2026-12-04','Reference day of each rate is preserved');
  assert.match(body.note,/posledné overené/);
 });
});

test('ECB: stale copy older than a week is not served',async()=>{
 const cache=memoryCache();
 let available=true;
 await withEnv({cache,fetchImpl:async()=>available?new Response(ecbCsv):new Response('',{status:503})},async()=>{
  await ecb({request:request('/api/ecb-rates')});
  await ageCache(cache,8*24*60*60*1000);
  available=false;
  assert.equal((await ecb({request:request('/api/ecb-rates')})).status,503);
 });
});

test('World Bank: works without a request context and falls back to stale data on timeout',async()=>{
 const cache=memoryCache();
 let available=true;
 await withEnv({cache,fetchImpl:async()=>{if(!available)throw new DOMException('slow','TimeoutError');return wbJson();}},async()=>{
  const live=await indicators();
  assert.equal(live.status,200);
  await ageCache(cache,13*60*60*1000);
  available=false;
  const fallback=await indicators({request:request('/api/ukazovatele')});
  assert.equal(fallback.status,200);
  const body=await fallback.json();
  assert.equal(body.stale,true);
  assert.equal(body.upstreamFailureType,'TimeoutError');
  assert.equal(body.indicators.length,3);
 });
});

test('World Bank: upstream timeouts are bounded per attempt',async()=>{
 const timeouts=[];
 const originalTimeout=AbortSignal.timeout;
 AbortSignal.timeout=ms=>{timeouts.push(ms);return originalTimeout.call(AbortSignal,ms);};
 try{
  await withEnv({fetchImpl:async()=>new Response('',{status:502})},async()=>{
   const res=await indicators();
   assert.equal(res.status,503);
   assert.equal((await res.json()).upstreamStatus,502);
  });
 }finally{AbortSignal.timeout=originalTimeout;}
 assert.ok(timeouts.length>0&&timeouts.every(ms=>ms<=8000),'Each attempt must time out within 8 s');
});

const ratesCheck=data=>Array.isArray(data.rates)&&data.rates.length===4;
const rates=Array.from({length:4},()=>({rate:1}));
const now=Date.parse('2026-12-08T06:00:00Z');

test('health check: provider outage with explicit diagnostics is a warning, not a site failure',()=>{
 const r=classifyApiResponse('/api/ecb-rates',503,{error:'x',upstreamStatus:503},ratesCheck,now);
 assert.equal(r.kind,'upstream');
 assert.match(r.reason,/upstream HTTP 503/);
 const t=classifyApiResponse('/api/ukazovatele',503,{error:'x',upstreamFailureType:'TimeoutError'},()=>true,now);
 assert.equal(t.kind,'upstream');
});

test('health check: stale fallback is a warning until it becomes too old',()=>{
 const recent=classifyApiResponse('/api/ecb-rates',200,{rates,stale:true,checkedAt:'2026-12-06T16:00:00Z',upstreamStatus:503},ratesCheck,now);
 assert.equal(recent.kind,'upstream');
 assert.match(recent.reason,/2026-12-06T16:00:00Z/);
 const old=classifyApiResponse('/api/ecb-rates',200,{rates,stale:true,checkedAt:'2026-11-30T16:00:00Z'},ratesCheck,now);
 assert.equal(old.kind,'fail');
 assert.match(old.reason,/too old/);
});

test('health check: site bugs still fail',()=>{
 assert.equal(classifyApiResponse('/api/ecb-rates',503,{error:'x'},ratesCheck,now).kind,'fail','503 without upstream diagnostics is our bug');
 assert.equal(classifyApiResponse('/api/ecb-rates',500,{},ratesCheck,now).kind,'fail');
 assert.equal(classifyApiResponse('/api/ecb-rates',200,{rates:[]},ratesCheck,now).kind,'fail');
 assert.equal(classifyApiResponse('/api/ecb-rates',404,{},ratesCheck,now).kind,'fail');
 assert.equal(classifyApiResponse('/api/ecb-rates',200,{rates,stale:true},ratesCheck,now).kind,'fail','stale data must carry its verification time');
 assert.equal(classifyApiResponse('/api/ecb-rates',200,{rates},ratesCheck,now).kind,'ok');
});

test('health check: RPO provider outages are warnings, RPO without diagnostics fails',()=>{
 const check=data=>Array.isArray(data.results)&&data.results.length>0;
 assert.equal(classifyApiResponse('/api/rpo',503,{upstreamStatus:429},check,now).kind,'upstream');
 assert.equal(classifyApiResponse('/api/rpo',503,{stale:true,checkedAt:'2026-12-08T01:00:00Z',results:[{}]},check,now).kind,'upstream');
 assert.equal(classifyApiResponse('/api/rpo',503,{error:'x'},check,now).kind,'fail');
});

test('health check: only site failures fail the overall run',()=>{
 assert.equal(summarizeResults([{kind:'ok'},{kind:'upstream'},{kind:'upstream'}]).failed,false);
 assert.equal(summarizeResults([{kind:'ok'},{kind:'upstream'},{kind:'fail'}]).failed,true);
});

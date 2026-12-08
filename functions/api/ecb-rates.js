// Cloudflare Pages Function: narrow ECB proxy, no user-controlled upstream URLs.
import {UpstreamError,fetchUpstream,readVerifiedCache,saveVerifiedCache,upstreamDiagnostics} from './upstream-cache.mjs';
const CURRENCIES=['USD','CZK','GBP','PLN'];
const ENDPOINT='https://data-api.ecb.europa.eu/service/data/EXR/';
const CACHE_NAME='ecb-rates-v1';
// ECB publishes reference rates once per working day, so a recent verified copy is as good as live.
const FRESH_MS=30*60*1000;
// During an ECB outage visitors get the last verified rates (each labelled with its reference day) for up to a week.
const STALE_MAX_MS=7*24*60*60*1000;
function parseCsv(csv){const lines=csv.trim().split(/\r?\n/);if(lines.length<2)throw new Error('No ECB observations');const headers=lines[0].split(',');const dateIdx=headers.indexOf('TIME_PERIOD');const valueIdx=headers.indexOf('OBS_VALUE');if(dateIdx<0||valueIdx<0)throw new Error('Unexpected ECB format');const values=lines.slice(1).map(line=>{const cols=line.split(',');return {date:cols[dateIdx],rate:Number(cols[valueIdx])};}).filter(v=>/^\d{4}-\d{2}-\d{2}$/.test(v.date)&&Number.isFinite(v.rate)&&v.rate>0);if(!values.length)throw new Error('Missing ECB rate');return values.sort((a,b)=>b.date.localeCompare(a.date))[0];}
export const isValidRates=data=>Array.isArray(data?.rates)&&data.rates.length===CURRENCIES.length&&CURRENCIES.every((currency,i)=>data.rates[i]?.currency===currency&&Number(data.rates[i].rate)>0&&/^\d{4}-\d{2}-\d{2}$/.test(data.rates[i].date));
async function fetchRate(currency){
 const url=ENDPOINT+'D.'+currency+'.EUR.SP00.A?lastNObservations=1&format=csvdata';
 const response=await fetchUpstream(url,{headers:{Accept:'text/csv'},timeoutMs:6000,label:'ECB'});
 let text;
 try{text=await response.text();}catch{throw new UpstreamError('ECB body unreadable',{failureType:'NetworkError'});}
 try{return {currency,...parseCsv(text)};}catch{throw new UpstreamError('ECB invalid data',{failureType:'InvalidResponse'});}
}
export async function onRequestGet({request}={}){
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age=1800, s-maxage=21600','Access-Control-Allow-Origin':'https://vsetko24.sk'};
 const fresh=await readVerifiedCache(CACHE_NAME,request,{maxAgeMs:FRESH_MS,validate:isValidRates});
 if(fresh)return new Response(JSON.stringify(fresh),{headers});
 try{
  const results=await Promise.all(CURRENCIES.map(fetchRate));
  const data={base:'EUR',source:'European Central Bank',sourceUrl:'https://data.ecb.europa.eu/',rates:results,checkedAt:new Date().toISOString(),disclaimer:'Referenčné kurzy ECB, nie obchodné kurzy bánk.'};
  await saveVerifiedCache(CACHE_NAME,request,data,{retainSeconds:STALE_MAX_MS/1000});
  return new Response(JSON.stringify(data),{headers});
 }catch(error){
  console.error('ECB rates unavailable',{type:error?.name||'Error'});
  const diagnostics=upstreamDiagnostics(error);
  const noStore={...headers,'Cache-Control':'no-store'};
  const stale=await readVerifiedCache(CACHE_NAME,request,{maxAgeMs:STALE_MAX_MS,validate:isValidRates});
  if(stale)return new Response(JSON.stringify({...stale,stale:true,...diagnostics,note:'ECB je momentálne nedostupná. Zobrazujeme posledné overené referenčné kurzy; pri každom kurze je uvedený jeho referenčný deň.'}),{headers:noStore});
  return new Response(JSON.stringify({error:'Kurzy momentálne nie sú dostupné. Skúste to neskôr.',...diagnostics}),{status:503,headers:noStore});
 }
}

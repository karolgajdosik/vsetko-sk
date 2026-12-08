// Public World Bank API; latest available annual observations, not real-time values.
import {UpstreamError,fetchUpstream,readVerifiedCache,saveVerifiedCache,upstreamDiagnostics} from './upstream-cache.mjs';
const SERIES=[{code:'SP.POP.TOTL',name:'Počet obyvateľov',unit:'osôb'},{code:'NY.GDP.MKTP.CD',name:'HDP v bežných USD',unit:'USD'},{code:'NY.GDP.MKTP.KD.ZG',name:'Rast reálneho HDP',unit:'%'}];
const CACHE_NAME='worldbank-indicators-v1';
// Annual statistics change a few times per year; avoid hitting the slow World Bank API on every visit.
const FRESH_MS=12*60*60*1000;
const STALE_MAX_MS=30*24*60*60*1000;
const json=(data,status=200,cacheControl=status===200?'public, max-age=3600, s-maxage=86400':'no-store')=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':cacheControl}});
export const isValidIndicators=data=>Array.isArray(data?.indicators)&&data.indicators.length===SERIES.length&&SERIES.every((s,i)=>data.indicators[i]?.code===s.code&&Number.isFinite(data.indicators[i].value)&&/^\d{4}$/.test(String(data.indicators[i].year)));
async function fetchSeries(s){
 const url='https://api.worldbank.org/v2/country/SVK/indicator/'+s.code+'?format=json&per_page=20';
 const res=await fetchUpstream(url,{headers:{Accept:'application/json'},timeoutMs:8000,label:'World Bank'});
 let data;
 try{data=await res.json();}catch{throw new UpstreamError('World Bank invalid JSON',{failureType:'InvalidResponse'});}
 if(!Array.isArray(data)||!Array.isArray(data[1]))throw new UpstreamError('World Bank invalid response',{failureType:'InvalidResponse'});
 const obs=data[1].find(x=>Number.isFinite(x?.value)&&/^\d{4}$/.test(String(x.date)));
 if(!obs)throw new UpstreamError('World Bank missing observations',{failureType:'InvalidResponse'});
 return {...s,value:obs.value,year:obs.date};
}
export async function onRequestGet({request}={}){
 const fresh=await readVerifiedCache(CACHE_NAME,request,{maxAgeMs:FRESH_MS,validate:isValidIndicators});
 if(fresh)return json(fresh);
 try{
  const indicators=await Promise.all(SERIES.map(fetchSeries));
  const data={country:'Slovensko',source:'World Bank Open Data',sourceUrl:'https://data.worldbank.org/country/slovak-republic',checkedAt:new Date().toISOString(),indicators,note:'Najnovšie dostupné ročné údaje. Jednotlivé ukazovatele môžu byť za rôzne roky a môžu sa spätne revidovať.'};
  await saveVerifiedCache(CACHE_NAME,request,data,{retainSeconds:STALE_MAX_MS/1000});
  return json(data);
 }catch(error){
  console.error('World Bank indicators unavailable',{type:error?.name||'Error'});
  const diagnostics=upstreamDiagnostics(error);
  const stale=await readVerifiedCache(CACHE_NAME,request,{maxAgeMs:STALE_MAX_MS,validate:isValidIndicators});
  if(stale)return json({...stale,stale:true,...diagnostics,note:'World Bank je momentálne nedostupná. Zobrazujeme posledné overené ročné údaje.'},200,'no-store');
  return json({error:'Štatistické údaje sa momentálne nepodarilo načítať.',...diagnostics},503);
 }
}

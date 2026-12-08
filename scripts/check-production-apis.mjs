import {appendFileSync} from 'node:fs';
import {classifyApiResponse,summarizeResults} from './production-api-health-utils.mjs';
import {probeOfficialRpo} from './rpo-upstream-probe.mjs';
// Live production API smoke test. Runs separately from deterministic PR validation.
// Provider outages (ECB, World Bank, RPO ...) are reported as warnings; only problems
// of the site itself fail the check and open the outage issue.
const base=process.env.SITE_URL||'https://vsetko24.sk';
const ATTEMPTS=3;
const endpoints=[
  {path:'/api/ecb-rates',check:data=>Array.isArray(data.rates)&&data.rates.length===4&&data.rates.every(x=>Number(x.rate)>0)},
  {path:'/api/ukazovatele',check:data=>Array.isArray(data.indicators)&&data.indicators.length===3},
  {path:'/api/rpo?ico=31333532',check:data=>data.ico==='31333532'&&Array.isArray(data.results)&&data.results.some(x=>x.identifier==='31333532'&&typeof x.name==='string'&&x.name.trim().length>0)},
  {path:'/api/nabijacky?lat=48.1486&lon=17.1077&distance=30',check:data=>Array.isArray(data.stations)}
];
const results=[];
for(const item of endpoints){
 const url=new URL(item.path,base);
 let result;
 for(let attempt=1;attempt<=ATTEMPTS;attempt++){
  try{
   const response=await fetch(url,{signal:AbortSignal.timeout(45000),headers:{Accept:'application/json','User-Agent':'VSETKO24-production-health-check'}});
   let data;
   try{data=await response.json();}catch{throw Error('HTTP '+response.status+': invalid JSON response');}
   result=classifyApiResponse(url.pathname,response.status,data,item.check);
  }catch(error){
   result={ok:false,kind:'fail',reason:error.message};
  }
  if(result.ok){console.log('PASS',url.pathname,'attempt',attempt);break;}
  console.error('Attempt',attempt,'for',url.pathname,'['+result.kind+']',result.reason);
  if(attempt<ATTEMPTS)await new Promise(resolve=>setTimeout(resolve,5000*attempt));
 }
 results.push({path:url.pathname,...result});
 if(result.kind==='upstream'){
  console.log('::warning title=Externý zdroj nedostupný::'+url.pathname+': '+result.reason);
 }else if(result.kind==='fail'){
  console.error('FAIL',url.pathname,'after',ATTEMPTS,'attempts:',result.reason);
 }
 if(!result.ok&&url.pathname==='/api/rpo'){
  // A second vantage point helps distinguish provider failures from Cloudflare-to-provider issues.
  // Never use this diagnostic result to mark the production endpoint healthy.
  const probe=await probeOfficialRpo();
  console.error('DIAGNOSTIC RPO official upstream from GitHub runner:',probe.status,probe.detail,'(not proof of Cloudflare reachability)');
 }
}
const summary=summarizeResults(results);
if(process.env.GITHUB_STEP_SUMMARY){
 const icon={ok:'✅',upstream:'⚠️',fail:'❌'};
 const lines=['### Produkčné API','','| Endpoint | Stav | Detail |','|---|---|---|',...results.map(r=>'| `'+r.path+'` | '+icon[r.kind]+' '+r.kind+' | '+(r.reason||'OK').replaceAll('|','\\|')+' |'),''];
 if(summary.upstream.length&&!summary.failed)lines.push('Externý poskytovateľ je dočasne nedostupný, stránka sa však správa správne. Nejde o chybu webu.','');
 try{appendFileSync(process.env.GITHUB_STEP_SUMMARY,lines.join('\n')+'\n');}catch{}
}
if(summary.failed){console.error(summary.failures.length+' production API checks failed');process.exitCode=1;}
else if(summary.upstream.length)console.log('Site APIs behave correctly; '+summary.upstream.length+' external provider(s) temporarily unavailable (warning only)');
else console.log('All production API smoke checks passed');

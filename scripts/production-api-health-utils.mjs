// Pure diagnostic classification for the live production API check.
//  - 'ok'       live data verified by the site.
//  - 'upstream' the external provider (ECB, World Bank, RPO, ...) is down or slow, our endpoint
//               answered correctly and said so (stale fallback or explicit upstream diagnostics).
//               This is reported as a warning, not as a site failure.
//  - 'fail'     the site itself misbehaves (wrong schema, unexpected status, unreachable, invalid JSON)
//               or a provider outage has lasted so long that the fallback data is too old.
// A stale RPO cache is useful to visitors but is never live API health.
const DAY=24*60*60*1000;
// Stale fallback data older than this escalates the outage to a real failure so it is not ignored forever.
export const STALE_ESCALATION_MS={'/api/ecb-rates':4*DAY,'/api/ukazovatele':14*DAY,'/api/rpo':1*DAY};

function upstreamDetail(data){
 if(Number.isInteger(data?.upstreamStatus)&&data.upstreamStatus>=400&&data.upstreamStatus<=599)return 'upstream HTTP '+data.upstreamStatus;
 if(typeof data?.upstreamFailureType==='string'&&/^[A-Za-z]{1,40}$/.test(data.upstreamFailureType))return 'upstream '+data.upstreamFailureType;
 return '';
}
const validDate=value=>typeof value==='string'&&!Number.isNaN(Date.parse(value))?value:null;

export function classifyApiResponse(path,status,data,check,now=Date.now()){
 let valid=false;
 try{valid=Boolean(check(data));}catch{valid=false;}
 const detail=upstreamDetail(data);
 const staleSince=data?.stale===true?validDate(data.checkedAt):null;
 const escalateAfter=STALE_ESCALATION_MS[path]??DAY;
 const staleTooOld=staleSince!==null&&now-Date.parse(staleSince)>escalateAfter;

 if(status>=200&&status<300){
  if(!valid)return {ok:false,kind:'fail',reason:'HTTP '+status+': unexpected response schema'};
  if(data?.stale!==true)return {ok:true,kind:'ok',reason:''};
  if(!staleSince)return {ok:false,kind:'fail',reason:'HTTP '+status+': stale response without a verification time'};
  const base='HTTP '+status+': provider unavailable'+(detail?' ('+detail+')':'')+'; serving verified data from '+staleSince+' marked stale';
  return staleTooOld?{ok:false,kind:'fail',reason:base+' – outage too long, data is too old'}:{ok:false,kind:'upstream',reason:base};
 }
 if(path==='/api/rpo'&&status===503){
  const upstream=detail?' ('+detail+')':'';
  if(staleSince)return {ok:false,kind:staleTooOld?'fail':'upstream',reason:'HTTP 503: RPO live lookup unavailable'+upstream+'; verified cached data from '+staleSince+' marked stale'};
  return {ok:false,kind:detail?'upstream':'fail',reason:'HTTP 503: RPO live lookup unavailable'+upstream+'; no verified cached result'};
 }
 if(status===503&&detail)return {ok:false,kind:'upstream',reason:'HTTP 503: provider unavailable ('+detail+'); no verified cached data'};
 if(status===429)return {ok:false,kind:'fail',reason:'HTTP 429: rate limited'};
 return {ok:false,kind:'fail',reason:'HTTP '+status};
}

// Backwards-compatible wrapper used by older callers and tests.
export function evaluateApiResponse(path,status,data,check,now){
 const {ok,reason}=classifyApiResponse(path,status,data,check,now);
 return {ok,reason};
}

// Overall verdict: only real site failures fail the workflow; provider outages become warnings.
export function summarizeResults(results){
 const failures=results.filter(r=>r.kind==='fail');
 const upstream=results.filter(r=>r.kind==='upstream');
 return {failed:failures.length>0,failures,upstream};
}

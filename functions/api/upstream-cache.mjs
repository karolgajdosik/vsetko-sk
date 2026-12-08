// Shared resilience helpers for public data proxies (ECB, World Bank).
// The edge cache only ever stores responses that already passed validation, and
// any copy served during an upstream outage is explicitly marked as stale.
const CACHE_ORIGIN='https://vsetko24.sk';

const cacheKey=(name,request)=>{
 let origin=CACHE_ORIGIN;
 try{if(request?.url)origin=new URL(request.url).origin;}catch{}
 return new Request(origin+'/__edge-cache/'+name);
};

export function cacheAgeMs(data,now=Date.now()){
 const age=now-Date.parse(data?.checkedAt);
 return Number.isFinite(age)&&age>=0?age:null;
}

export async function readVerifiedCache(name,request,{maxAgeMs,validate}){
 try{
  const cache=globalThis.caches?.default;
  if(!cache)return null;
  const response=await cache.match(cacheKey(name,request));
  if(!response?.ok)return null;
  const data=await response.json();
  const age=cacheAgeMs(data);
  if(age===null||age>maxAgeMs||!validate(data))return null;
  return data;
 }catch(error){console.warn('Edge cache read unavailable',{name,type:error?.name||'Error'});return null;}
}

export async function saveVerifiedCache(name,request,data,{retainSeconds}){
 try{
  const cache=globalThis.caches?.default;
  if(!cache)return;
  await cache.put(cacheKey(name,request),new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age='+retainSeconds}}));
 }catch(error){console.warn('Edge cache write unavailable',{name,type:error?.name||'Error'});}
}

// Marks failures that originate at the upstream provider, so that monitoring can
// tell a provider outage apart from a bug in our own code.
export class UpstreamError extends Error{
 constructor(message,{status=null,failureType=null}={}){
  super(message);
  this.name='UpstreamError';
  this.upstreamStatus=Number.isInteger(status)?status:null;
  this.upstreamFailureType=failureType;
 }
}

export const upstreamDiagnostics=error=>error instanceof UpstreamError
 ?(error.upstreamStatus?{upstreamStatus:error.upstreamStatus}:{upstreamFailureType:error.upstreamFailureType||'UpstreamError'})
 :{};

// Fetches an upstream URL with a per-attempt timeout and a bounded number of retries.
// Network errors and timeouts become UpstreamError with failureType; HTTP errors carry status.
export async function fetchUpstream(url,{headers={},timeoutMs,attempts=2,retryDelayMs=400,label='Upstream'}){
 let lastError;
 for(let attempt=1;attempt<=attempts;attempt++){
  try{
   let response;
   try{response=await fetch(url,{headers,signal:AbortSignal.timeout(timeoutMs)});}
   catch(error){throw new UpstreamError(label+' network failure',{failureType:['TimeoutError','AbortError'].includes(error?.name)?'TimeoutError':'NetworkError'});}
   if(!response.ok)throw new UpstreamError(label+' HTTP '+response.status,{status:response.status});
   return response;
  }catch(error){
   lastError=error;
   console.warn(label+' request failed',{attempt,type:error?.upstreamFailureType||error?.name||'Error',status:error?.upstreamStatus??null});
   const permanent=error?.upstreamStatus>=400&&error.upstreamStatus<500&&![408,425,429].includes(error.upstreamStatus);
   if(permanent||attempt===attempts)break;
   if(retryDelayMs)await new Promise(resolve=>setTimeout(resolve,retryDelayMs*attempt));
  }
 }
 throw lastError;
}

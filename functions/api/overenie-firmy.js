// Company check by IČO: accounting statements (RÚZ), insolvency proceedings (REPLIK,
// the register that replaced Register úpadcov on 1. 10. 2025) and Finančná správa
// information lists (VAT payers, VAT deregistration grounds, tax debtors).
// Each source is checked independently. A failed or unconfigured source is reported
// as such and never presented as "no record found".
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':status===200?'public, max-age=600, s-maxage=3600':'no-store'}});
const TIMEOUT=8000;

export const SOURCES=Object.freeze({
 ruz:{label:'Register účtovných závierok',url:'https://www.registeruz.sk/cruz-public/domain/accountingentity/simplesearch'},
 insolvency:{label:'Register predinsolvenčných, likvidačných a insolvenčných konaní',url:'https://replik.justice.sk/ru-verejnost-web/'},
 vat:{label:'Finančná správa – registrovaní platitelia DPH',url:'https://www.financnasprava.sk/sk/elektronicke-sluzby/verejne-sluzby/zoznamy'},
 vatRisk:{label:'Finančná správa – platitelia DPH s dôvodmi na zrušenie registrácie',url:'https://www.financnasprava.sk/sk/elektronicke-sluzby/verejne-sluzby/zoznamy'},
 taxDebtors:{label:'Finančná správa – zoznam daňových dlžníkov',url:'https://www.financnasprava.sk/sk/elektronicke-sluzby/verejne-sluzby/zoznamy'}
});

const PROCEEDING_TYPES=Object.freeze({RESTRUKTURALIZACIA:'Reštrukturalizácia',KONKURZ:'Konkurz',MALYKONKURZ:'Malý konkurz',ODDLZENIE_KONKURZ:'Oddlženie konkurzom',ODDLZENIE_SPLATKOVY_KALENDAR:'Oddlženie splátkovým kalendárom',LIKVIDACIA:'Likvidácia',VPR:'Verejná preventívna reštrukturalizácia',INE:'Iné konanie'});

const isoDate=value=>{
 if(typeof value!=='string')return null;
 const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
 if(!m)return null;
 const d=new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00Z`);
 return Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==`${m[1]}-${m[2]}-${m[3]}`?null:d.toISOString().slice(0,10);
};
const text=value=>typeof value==='string'&&value.trim()?value.trim().slice(0,300):null;

async function getJson(url,headers={}){
 const res=await fetch(url,{headers:{Accept:'application/json',...headers},signal:AbortSignal.timeout(TIMEOUT)});
 if(!res.ok)throw Object.assign(Error('HTTP '+res.status),{upstreamStatus:res.status});
 return res.json();
}

/* ---------- RÚZ ---------- */
export async function checkRuz(ico){
 const base='https://www.registeruz.sk/cruz-public/api/';
 const list=await getJson(base+'uctovne-jednotky?zmenene-od=2000-01-01&ico='+ico);
 const ids=Array.isArray(list?.id)?list.id.filter(Number.isSafeInteger):null;
 if(!ids)throw Error('RUZ unexpected list shape');
 if(!ids.length)return {status:'not_found'};
 // A single IČO can have several accounting units (e.g. a historical record). Use the newest.
 const units=[];
 for(const id of ids.slice(-3)){
  const unit=await getJson(base+'uctovna-jednotka?id='+id);
  if(unit&&String(unit.ico)===ico)units.push(unit);
 }
 if(!units.length)return {status:'not_found'};
 units.sort((a,b)=>String(b.datumPoslednejUpravy||'').localeCompare(String(a.datumPoslednejUpravy||'')));
 const unit=units[0];
 const statementIds=Array.isArray(unit.idUctovnychZavierok)?unit.idUctovnychZavierok.filter(Number.isSafeInteger):[];
 const statements=[];
 // Newest IDs are last; fetch at most three most recent statements.
 for(const id of statementIds.slice(-3).reverse()){
  try{
   const s=await getJson(base+'uctovna-zavierka?id='+id);
   statements.push({id,periodFrom:text(s?.obdobieOd),periodTo:text(s?.obdobieDo),filed:isoDate(s?.datumPodania),type:text(s?.typ),pdfUrl:'https://www.registeruz.sk/cruz-public/domain/financialreport/pdf/'+id});
  }catch(error){console.warn('RUZ statement unavailable',{type:error?.name||'Error'});}
 }
 statements.sort((a,b)=>String(b.periodTo||'').localeCompare(String(a.periodTo||'')));
 return {status:'found',name:text(unit.nazovUJ),legalForm:text(unit.pravnaForma),city:text(unit.mesto),founded:isoDate(unit.datumZalozenia),dissolved:isoDate(unit.datumZrusenia),size:text(unit.velkostOrganizacie),statementCount:statementIds.length,statements};
}

/* ---------- REPLIK (SOAP, public production endpoint without registration) ---------- */
const NS='datatypes.konanie.verejnost.ru.sk.hp.com';
export function replikEnvelope(ico){
 return `<?xml version="1.0" encoding="UTF-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:dat="${NS}"><soapenv:Header/><soapenv:Body><dat:getKonaniePodlaICORequest><dat:Ico>${ico}</dat:Ico><dat:Stranka>0</dat:Stranka><dat:VysledkovNaStranku>20</dat:VysledkovNaStranku><dat:TypTriedenia>DatumPoslednejUdalosti</dat:TypTriedenia></dat:getKonaniePodlaICORequest></soapenv:Body></soapenv:Envelope>`;
}
const decodeXml=s=>s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n))).replace(/&amp;/g,'&');
const blocks=(xml,tag)=>[...xml.matchAll(new RegExp(`<(?:[\\w-]+:)?${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${tag}>`,'g'))].map(m=>m[1]);
const field=(xml,tag)=>{const b=blocks(xml,tag)[0];return b==null||/</.test(b)?null:decodeXml(b).trim()||null;};

export function parseReplik(xml,ico){
 if(typeof xml!=='string'||!/getKonaniePodlaICOResponse/.test(xml))throw Error('REPLIK unexpected response');
 if(/<(?:[\w-]+:)?Fault[\s>]/.test(xml))throw Error('REPLIK fault');
 const total=Number(field(xml,'VysledkovCelkom')??0);
 const items=blocks(xml,'KonanieInfo').map(b=>({
  fileRef:field(b,'SpisovaZnackaSudu'),
  type:PROCEEDING_TYPES[field(b,'Typ')]??null,
  started:isoDate(field(b,'DatumZacatiaKonania')??''),
  ended:isoDate(field(b,'DatumUkonceniaProcesu')??''),
  lastEvent:isoDate(field(b,'DatumPoslednejUdalosti')??''),
  state:field(b,'StavKonania'),
  court:field(b,'SudNazov'),
  debtorIco:field(b,'DlznikIco')
 })).filter(x=>x.debtorIco===ico).slice(0,20);
 return {status:items.length?'found':'not_found',total:Number.isFinite(total)?total:items.length,proceedings:items};
}

export async function checkInsolvency(ico){
 const res=await fetch('https://replik-ws.justice.sk/ru-verejnost-ws/',{method:'POST',headers:{'Content-Type':'text/xml; charset=utf-8',SOAPAction:'""',Accept:'text/xml'},body:replikEnvelope(ico),signal:AbortSignal.timeout(TIMEOUT)});
 if(!res.ok)throw Object.assign(Error('HTTP '+res.status),{upstreamStatus:res.status});
 return parseReplik(await res.text(),ico);
}

/* ---------- Finančná správa OpenData (needs a free API key in FS_OPENDATA_KEY) ---------- */
export async function checkFsList(dataset,ico,key){
 if(!key)return {status:'not_configured'};
 const body=await getJson(`https://iz.opendata.financnasprava.sk/api/data/${dataset}/search?column=ico&search=${ico}&page=1`,{key});
 const rows=Array.isArray(body?.data)?body.data:Array.isArray(body)?body:null;
 if(!rows)throw Error('FS unexpected response');
 const match=rows.filter(r=>r&&String(r.ico??r.ICO??'').padStart(8,'0')===ico);
 return {status:match.length?'found':'not_found',records:match.slice(0,3).map(r=>({name:text(r.nazov_ds??r.nazov_subjektu??r.nazov),vatId:text(r.ic_dph),since:isoDate(String(r.datum_reg??r.datum_zverejnenia??'')),reason:text(r.dovod_zrusenia??r.dovod)}))};
}

const settle=async(fn,label)=>{
 try{return await fn();}
 catch(error){console.warn('Company check source unavailable',{source:label,type:error?.name||'Error',status:error?.upstreamStatus??null});return {status:'unavailable'};}
};

export async function onRequestGet({request,env}){
 const ico=new URL(request.url).searchParams.get('ico')?.trim()||'';
 if(!/^\d{8}$/.test(ico))return json({error:'Zadajte platné osemmiestne IČO.'},400);
 const key=env?.FS_OPENDATA_KEY||'';
 const [ruz,insolvency,vat,vatRisk,taxDebtors]=await Promise.all([
  settle(()=>checkRuz(ico),'ruz'),
  settle(()=>checkInsolvency(ico),'insolvency'),
  settle(()=>checkFsList('ds_dphs',ico,key),'vat'),
  settle(()=>checkFsList('ds_dphz',ico,key),'vatRisk'),
  settle(()=>checkFsList('ds_dsdd',ico,key),'taxDebtors')
 ]);
 const checks={ruz,insolvency,vat,vatRisk,taxDebtors};
 for(const [name,value] of Object.entries(checks))Object.assign(value,{source:SOURCES[name].label,sourceUrl:SOURCES[name].url});
 const anyLive=Object.values(checks).some(c=>c.status==='found'||c.status==='not_found');
 return json({ico,checks,checkedAt:new Date().toISOString(),note:'Informatívny prehľad z verejných registrov. Neoznačuje firmu za spoľahlivú ani nespoľahlivú; rozhodujúce sú údaje v oficiálnych registroch.'},anyLive?200:503);
}

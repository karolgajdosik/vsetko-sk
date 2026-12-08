import type { APIRoute } from 'astro';
import guides from '../data/guides.json';
import calculators from '../data/calculators.json';
import scenarios from '../data/scenarios.json';
import hubs from '../data/hubs.json';
import tools from '../data/suite-tools.json';
import search from '../data/search.json';

const paths = ['/moje-centrum/situacie/', '/moje-centrum/uspory/', '/moje-centrum/zaloha/', '/', '/sluzby/', '/ai/', '/moje-centrum/kalendar/', '/moje-centrum/', '/moje-centrum/dokumenty/', '/hladat/', ...hubs.map(h=>`/sluzby/${h.slug}/`), ...tools.map(t=>`/nastroje/${t.slug}/`), '/financie/', '/auto/', '/urady/', '/o-projekte/', '/kontakt/', '/ochrana-sukromia/', '/kalkulacky/', '/navody/', '/financie/porovnanie-hypotek/', '/auto/porovnanie-nakladov/', '/kalkulacky/naklady-na-auto/', '/sprievodca/', '/data/', '/data/kurzy/', '/data/firmy/', '/data/nabijacky/', '/data/ukazovatele/', '/data/hypoteky-nbs/', '/data/statdata/', '/pristupnost/', ...scenarios.map(s=>`/sprievodca/${s.slug}/`),...calculators.map(t=>`/kalkulacky/${t.slug}/`),...guides.map(g=>`/navody/${g.slug}/`)];
// Every static .astro page is included automatically so new pages cannot be forgotten.
const staticPages = Object.keys(import.meta.glob('./**/*.astro'))
  .filter(file => !file.includes('[') && !/\/404\.astro$/.test(file))
  .map(file => file.slice(1).replace(/\.astro$/, '/').replace(/\/index\/$/, '/'));
// The shared public catalogue also contains links to sections of a page.
const discoverablePaths = new Set([...paths, ...staticPages, ...search.map(entry => entry.url.split('#')[0])]);
// Editorial dates such as "13. 11. 2026" become ISO lastmod values.
const isoDate = (value?: string) => { const m = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})$/.exec(String(value ?? '').trim()); return m ? `${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}` : undefined; };
const lastmod = new Map<string, string>(guides.flatMap(g => { const d = isoDate((g as any).updated); return d ? [[`/navody/${g.slug}/`, d] as [string,string]] : []; }));
export const GET: APIRoute = ({site}) => {
 const origin=site ?? new URL('https://vsetko24.sk');
 const xml='<?xml version="1.0" encoding="UTF-8"?>\n'+'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+[...discoverablePaths].map(path=>`<url><loc>${new URL(path,origin).href}</loc>${lastmod.has(path)?`<lastmod>${lastmod.get(path)}</lastmod>`:''}</url>`).join('')+'</urlset>';
 return new Response(xml,{headers:{'Content-Type':'application/xml; charset=utf-8'}});
};

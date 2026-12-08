import type { APIRoute } from 'astro';
import months from '../../data/monthly-tasks.json';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Monthly "what to sort out" digest as RSS: a newsletter without collecting e-mail addresses.
export const GET: APIRoute = ({ site }) => {
  const base = site ?? new URL('https://vsetko24.sk');
  const page = new URL('/co-vybavit/', base).href;
  const horizon = Date.now() + 31 * 86400000;
  const items = months
    .map(m => ({ ...m, date: new Date(m.month + '-01T06:00:00Z') }))
    .filter(m => m.date.getTime() <= horizon)
    .reverse()
    .map(m => `<item><title>${esc('Čo vybaviť: ' + m.title)}</title><link>${page}#m-${m.month}</link><guid isPermaLink="false">vsetko24-co-vybavit-${m.month}</guid><pubDate>${m.date.toUTCString()}</pubDate><description>${esc('<ul>' + m.items.map(i => `<li>${esc(i.text)} <a href="${new URL(i.href, base).href}">Podrobnosti</a></li>`).join('') + '</ul>')}</description></item>`)
    .join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>VŠETKO24.sk – Čo vybaviť tento mesiac</title><link>${page}</link><description>Mesačný prehľad termínov a povinností na Slovensku.</description><language>sk</language>${items}</channel></rss>`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};

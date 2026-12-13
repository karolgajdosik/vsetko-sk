import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestGet, parseReplik, replikEnvelope} from '../functions/api/overenie-firmy.js';

async function withFetch(handler, fn) {
  const original = globalThis.fetch;
  globalThis.fetch = handler;
  try { await fn(); } finally { globalThis.fetch = original; }
}
const req = (q) => ({request: new Request('https://vsetko24.sk/api/overenie-firmy' + q), env: {}});
const ok = (body) => new Response(JSON.stringify(body), {status: 200, headers: {'Content-Type': 'application/json'}});
const replikXml = (items, total = items.length) => `<?xml version="1.0"?><SOAP-ENV:Envelope xmlns:SOAP-ENV="http://schemas.xmlsoap.org/soap/envelope/"><SOAP-ENV:Body><ns2:getKonaniePodlaICOResponse xmlns:ns2="datatypes.konanie.verejnost.ru.sk.hp.com"><ns2:KonanieInfoList>${items.map(i => `<ns2:KonanieInfo><ns2:Id>1</ns2:Id><ns2:SpisovaZnackaSpravcu>S1</ns2:SpisovaZnackaSpravcu><ns2:SpisovaZnackaSudu>${i.ref}</ns2:SpisovaZnackaSudu><ns2:Typ>${i.type}</ns2:Typ><ns2:DatumZacatiaKonania>2026-03-04</ns2:DatumZacatiaKonania><ns2:DlznikIco>${i.ico}</ns2:DlznikIco><ns2:SudNazov>Okresný súd Bratislava I</ns2:SudNazov><ns2:StavKonania>Prebiehajúce &amp; aktívne</ns2:StavKonania><ns2:PocetPopreti>0</ns2:PocetPopreti></ns2:KonanieInfo>`).join('')}</ns2:KonanieInfoList><ns2:VysledkovCelkom>${total}</ns2:VysledkovCelkom></ns2:getKonaniePodlaICOResponse></SOAP-ENV:Body></SOAP-ENV:Envelope>`;

test('invalid IČO is rejected without upstream calls', async () => {
  await withFetch(async () => { throw Error('should not fetch'); }, async () => {
    assert.equal((await onRequestGet(req('?ico=123'))).status, 400);
    assert.equal((await onRequestGet(req('?ico=1234567a'))).status, 400);
  });
});

test('SOAP envelope uses the documented namespace and escapes nothing user-controlled', () => {
  const xml = replikEnvelope('31333532');
  assert.match(xml, /xmlns:dat="datatypes\.konanie\.verejnost\.ru\.sk\.hp\.com"/);
  assert.match(xml, /<dat:Ico>31333532<\/dat:Ico>/);
});

test('REPLIK response is parsed and only exact IČO matches are kept', () => {
  const r = parseReplik(replikXml([{ref: '1K/1/2026', type: 'KONKURZ', ico: '31333532'}, {ref: '2R/2/2026', type: 'RESTRUKTURALIZACIA', ico: '99999999'}], 2), '31333532');
  assert.equal(r.status, 'found');
  assert.equal(r.proceedings.length, 1);
  assert.equal(r.proceedings[0].type, 'Konkurz');
  assert.equal(r.proceedings[0].state, 'Prebiehajúce & aktívne');
  assert.equal(r.proceedings[0].started, '2026-03-04');
  assert.equal(parseReplik(replikXml([]), '31333532').status, 'not_found');
  assert.throws(() => parseReplik('<html>error</html>', '31333532'));
});

test('all sources combined; FS lists without a key are reported as not configured', async () => {
  const seen = [];
  await withFetch(async (url, init) => {
    url = String(url); seen.push(url);
    if (url.includes('replik-ws.justice.sk')) { assert.equal(init.method, 'POST'); return new Response(replikXml([]), {status: 200}); }
    if (url.includes('uctovne-jednotky')) return ok({id: [101], existujeDalsieId: false});
    if (url.includes('uctovna-jednotka?id=101')) return ok({id: 101, ico: '31333532', nazovUJ: 'Firma s.r.o.', mesto: 'Bratislava', idUctovnychZavierok: [5, 6], datumPoslednejUpravy: '2026-06-01'});
    if (url.includes('uctovna-zavierka?id=6')) return ok({obdobieOd: '2025-01', obdobieDo: '2025-12', datumPodania: '2026-05-20', typ: 'Riadna'});
    if (url.includes('uctovna-zavierka?id=5')) return ok({obdobieOd: '2024-01', obdobieDo: '2024-12', datumPodania: '2025-05-20', typ: 'Riadna'});
    throw Error('unexpected ' + url);
  }, async () => {
    const res = await onRequestGet(req('?ico=31333532'));
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.checks.insolvency.status, 'not_found');
    assert.equal(body.checks.ruz.status, 'found');
    assert.equal(body.checks.ruz.name, 'Firma s.r.o.');
    assert.equal(body.checks.ruz.statements[0].periodTo, '2025-12');
    assert.match(body.checks.ruz.statements[0].pdfUrl, /^https:\/\/www\.registeruz\.sk\//);
    for (const k of ['vat', 'vatRisk', 'taxDebtors']) assert.equal(body.checks[k].status, 'not_configured');
    assert.ok(!seen.some(u => u.includes('financnasprava')), 'FS must not be called without a key');
    assert.ok(Object.values(body.checks).every(c => c.sourceUrl.startsWith('https://')));
  });
});

test('FS lists use the key header and match exact IČO', async () => {
  await withFetch(async (url, init) => {
    url = String(url);
    if (url.includes('financnasprava')) {
      assert.equal(init.headers.key, 'secret');
      if (url.includes('ds_dphs')) return ok({data: [{ico: '31333532', ic_dph: 'SK2020317068', nazov_ds: 'Firma s.r.o.', datum_reg: '2010-01-01'}]});
      if (url.includes('ds_dsdd')) return ok({data: [{ico: '11111111'}]});
      return ok({data: []});
    }
    return new Response('down', {status: 503});
  }, async () => {
    const res = await onRequestGet({request: new Request('https://vsetko24.sk/api/overenie-firmy?ico=31333532'), env: {FS_OPENDATA_KEY: 'secret'}});
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.checks.vat.status, 'found');
    assert.equal(body.checks.vat.records[0].vatId, 'SK2020317068');
    assert.equal(body.checks.taxDebtors.status, 'not_found');
    assert.equal(body.checks.vatRisk.status, 'not_found');
    assert.equal(body.checks.ruz.status, 'unavailable');
    assert.equal(body.checks.insolvency.status, 'unavailable');
  });
});

test('outage of every source is a 503 and never reported as no record', async () => {
  await withFetch(async () => new Response('down', {status: 503}), async () => {
    const res = await onRequestGet(req('?ico=31333532'));
    assert.equal(res.status, 503);
    assert.equal(res.headers.get('Cache-Control'), 'no-store');
    const body = await res.json();
    assert.ok(Object.values(body.checks).every(c => c.status !== 'not_found'));
  });
});

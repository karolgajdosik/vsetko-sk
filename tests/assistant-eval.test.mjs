import test from 'node:test';
import assert from 'node:assert/strict';
import {rankCatalog, questionWords} from '../functions/api/assistant.js';
import {CATALOG} from '../functions/api/assistant-catalog.mjs';

// Fixed set of real-world Slovak questions. Each must find the expected page among the top 3 sources
// that the assistant hands to the model. Run after changing search.json, the catalog or ranking.
const QUESTIONS = [
  ['Ako podám daňové priznanie ako zamestnanec?', '/navody/danove-priznanie-zamestnanca/'],
  ['Dokedy musím požiadať o ročné zúčtovanie dane?', '/navody/rocne-zuctovanie-dane/'],
  ['Ako poukázať 2 percentá dane?', '/navody/poukazanie-2-percent-dane/'],
  ['Koľko je daňový bonus na dieťa?', '/navody/danovy-bonus-na-dieta/'],
  ['Ako zmeniť zdravotnú poisťovňu?', '/navody/zmena-zdravotnej-poistovne/'],
  ['Koľko dostanem na materskej?', '/kalkulacky/materska/'],
  ['Aká je výška rodičovského príspevku?', '/kalkulacky/rodicovsky-prispevok/'],
  ['Koľko dostanem na PN od Sociálnej poisťovne?', '/kalkulacky/nemocenske/'],
  ['Aké odvody platí živnostník?', '/kalkulacky/odvody-szco/'],
  ['Koľko je odstupné pri výpovedi pre nadbytočnosť?', '/kalkulacky/odstupne/'],
  ['Aká je výpovedná doba keď dám výpoveď?', '/navody/vypoved-a-odstupne/'],
  ['Ako zmeniť dodávateľa elektriny?', '/navody/zmena-dodavatela-energii/'],
  ['Na čo si dať pozor v nájomnej zmluve na byt?', '/navody/najomna-zmluva/'],
  ['Stratil som občiansky preukaz, čo mám robiť?', '/navody/strata-obcianskeho-preukazu/'],
  ['Ako vybaviť cestovný pas pre dieťa?', '/navody/cestovny-pas-pre-dieta/'],
  ['Ako si zmeniť trvalý pobyt?', '/navody/zmena-trvaleho-pobytu/'],
  ['Ako prepísať auto na nového majiteľa?', '/navody/prepis-auta/'],
  ['Kde kúpim diaľničnú známku?', '/navody/dialnicna-znamka-kupa/'],
  ['Čo potrebujem na STK?', '/navody/stk-priprava/'],
  ['Kedy treba prezuť zimné pneumatiky?', '/navody/zimne-pneumatiky/'],
  ['Čo robiť pri dopravnej nehode?', '/navody/nehoda-na-ceste/'],
  ['Ako funguje povinné zmluvné poistenie auta?', '/navody/povinne-zmluvne-poistenie/'],
  ['Leasing alebo úver na auto?', '/navody/leasing-alebo-uver/'],
  ['Koľko bude splátka hypotéky?', '/kalkulacky/hypotekarna-kalkulacka/'],
  ['Ako porovnať hypotéky z rôznych bánk?', '/navody/porovnanie-hypotek/'],
  ['Čo je RPMN a úrok?', '/navody/urok-a-rpmn/'],
  ['Ako refinancovať úver?', '/navody/refinancovanie-uveru/'],
  ['Aká veľká má byť finančná rezerva?', '/navody/financna-rezerva/'],
  ['Ako začať podnikať na živnosť?', '/navody/zacatie-podnikania/'],
  ['Ako prebieha dedičské konanie?', '/navody/dedicske-konanie/'],
  ['Čo treba vybaviť po úmrtí blízkeho?', '/navody/vybavenie-po-umrti/'],
  ['Ako vybaviť rodný list?', '/navody/rodny-list/'],
  ['Čo potrebujem na sobáš?', '/navody/sobas-na-slovensku/'],
  ['Koľko je čistá mzda z hrubej?', '/kalkulacky/cista-mzda/'],
  ['Ako nabíjať elektromobil doma?', '/navody/domace-nabijanie/'],
  ['Ako overiť vlastníka bytu v katastri?', '/navody/kataster-vlastnictvo/']
];

test('assistant retrieval finds the right page for a fixed Slovak question set', () => {
  const misses = [];
  for (const [question, url] of QUESTIONS) {
    const top = rankCatalog(CATALOG, questionWords(question)).slice(0, 3).map(item => item.url);
    if (!top.includes(url)) misses.push(`${question} → ${top.join(', ') || 'nič'} (čakané ${url})`);
  }
  assert.ok(QUESTIONS.length >= 30);
  assert.deepEqual(misses, [], 'Otázky bez správneho zdroja:\n' + misses.join('\n'));
});

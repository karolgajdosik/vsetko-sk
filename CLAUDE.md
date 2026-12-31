# CLAUDE.md – pravidlá projektu VŠETKO24.sk

Tento súbor je pre každého, kto na projekte pracuje (Claude aj ľudí). Ak je v rozpore so starším dokumentom v `docs/archive/`, platí tento súbor.

## Komunikácia

- Vlastník projektu píše po slovensky. Odpovede, texty na webe, názvy PR a popisy PR píš po slovensky.
- Kód, názvy premenných a komentáre v kóde môžu byť po anglicky (tak je väčšina existujúceho kódu).

## Stack

- Astro 5, statický výstup, `site: https://vsetko24.sk`, `trailingSlash: 'always'` (všetky interné odkazy končia `/`).
- Node.js 22. Závislosti sú `astro` a `three` (len 3D prstenec na úvode, načíta sa až po stránke; schválené 30. 12. 2026); nepridávaj nové npm balíky bez dôvodu a bez súhlasu vlastníka. Repozitár zatiaľ nemá `package-lock.json`; lokálne vygenerovaný lockfile nekomituj bez dohody.
- Cloudflare Pages + Pages Functions (`functions/api/*.js`). Žiadna databáza, žiadne platené API.
- Bez frameworkov na frontende: Astro komponenty a čisté `.mjs` moduly v `src/lib/`.

## Štruktúra

| Cesta | Obsah |
| --- | --- |
| `src/pages/` | Stránky a routy. Dynamické: `navody/[slug]`, `kalkulacky/[slug]`, `nastroje/[slug]`, `sluzby/`, `sprievodca/`, `vyriesit/`. Osobné nástroje (kalendár, dokumenty, zmluvy, domácnosť, záloha…) sú pod `moje-centrum/` so spoločnými kartami `MojeCentrumTabs.astro`; staré adresy presmerúva `public/_redirects` (301). `sitemap.xml.ts`, `robots.txt.ts`. |
| `src/layouts/Base.astro` | Spoločný layout, metadáta, téma, verzia CSS (`?v=`). |
| `src/components/` | Zdieľané Astro komponenty (hlavička, kontakt, dôveryhodnosť obsahu…). |
| `src/lib/` | Logika: kalkulačky (`calculations.mjs`), vyhľadávanie, osobné centrum, zmluvy, zálohy, export dokumentov. |
| `src/data/` | Obsah v JSON: `guides.json` (návody), `guide-details.json`, `search.json` (vyhľadávací index), `calculators.json`, `scenarios.json`, `hubs.json`, `site-operations.json` (prevádzkovateľ, kontakt). |
| `public/` | Statické súbory: `site.css` (jediný spoločný štýl), PWA worker, `_redirects`, obrázky. |
| `functions/api/` | Cloudflare Functions: `ecb-rates`, `ukazovatele` (World Bank), `rpo`, `nabijacky`, `assistant`. |
| `scripts/` | Kontroly obsahu, SEO, odkazov a produkcie, audity. |
| `tests/` | `*.test.mjs` = `node --test` (súčasť `npm test`); `*.mjs` bez `.test` = prehliadačové Playwright testy. |
| `docs/` | Aktuálne prevádzkové dokumenty. `docs/archive/` = história, neaktualizuje sa. |

## Príkazy

```bash
npm install
npm test             # musí prejsť pred každým PR
npm run build        # musí prejsť pred každým PR
npm run check:links  # po builde
npm run dev          # lokálny server
```

Pri úprave konkrétnej oblasti stačí počas práce spúšťať len príslušný test (`node --test tests/<súbor>.test.mjs`); celé `npm test` a build spusti pred pushom.

## Obsahové pravidlá

- Každý návod má oficiálny zdroj (`source.url` na https). Neuvádzaj poplatky, lehoty ani právne tvrdenia, ktoré nie sú overené v oficiálnom zdroji.
- Redakčný dátum nie je právne overenie; nepíš, že obsah je „právne overený“.
- Pravidlový sprievodca sa nesmie vydávať za generatívnu AI.
- Nový návod: pridaj ho do `src/data/guides.json` a zodpovedajúci záznam do `src/data/search.json`. `npm test` (`scripts/check-content.mjs`) kontroluje duplicity, kroky, zdroje a počty. Potom spusti `node scripts/build-assistant-catalog.mjs`, aby AI asistent videl nový obsah (test to overuje).
- Osobné údaje používateľov zostávajú v prehliadači. Nepridávaj sledovanie, cookies tretích strán ani odosielanie údajov na server.

## Dizajn

- Aktuálny vizuál je V10 (Graphite & Electric Blue). Všetky spoločné štýly sú v jednom súbore `public/site.css`: najprv základ, potom sekcia V10 (bývalý `design-v10.css`).
- Všetky podstránky majú spoločnú tmavú hlavičku s 3D prstencom podľa témy: skladá ju `src/lib/page-hero.mjs` v `Base.astro` z drobčekov, `h1` a prvého odseku, na stránkach sa nerobí nič navyše. Obrázky sú `public/images/ring-*.webp`, štýly v sekcii V13 v `site.css`.
- Obsah sa prispôsobuje aj širokým monitorom (sekcia V14 v `site.css`): od 1 400 px ide obsah na 92 % okna (najviac 2 240 px), od 1 700 px sa panely skladajú do dvoch stĺpcov a text drží najviac 86 znakov v riadku. Kontroluj 1 920, 2 370 a 2 560 px.
- Pri zmene CSS zvýš verziu v `?v=` v `src/layouts/Base.astro`, inak PWA a cache podržia starý súbor.
- Kontroluj mobil (360 px a 390 px), svetlú aj tmavú tému a Safari.

## Vetvy, PR a nasadenie

- Nikdy nepushuj priamo do `main`. Každá zmena ide cez PR do `main`.
- `main` sa po každom zlúčení **automaticky nasadí na produkciu** (Cloudflare Pages). Zlúčenie = zverejnenie.
- Zlučovanie, nasadenie a opravy chýb sa riadia jednotným štandardom všetkých webov v [`.github/AUTOMATIZACIA.md`](.github/AUTOMATIZACIA.md) (schválené vlastníkom 13. 12. 2026). `auto-merge.yml` zlúči každý PR, keď prejdú všetky kontroly (povinne `verify`). PR, ktorý mení `.github/workflows/`, dostane štítok `zlucit-rucne` a zlúči ho Claude vo vlákne. Ak PR nemá ísť von hneď, otvor ho ako draft alebo mu daj štítok `nezlucovat`.
- Žiadosť o zmeny (changes requested) blokuje automatické zlúčenie.
- Testy nikdy nevypínaj ani nepreskakuj, aby CI prešlo.
- Verzie sa označujú `V<číslo>` v názve PR (napr. „V10.2: …“) pri väčších vydaniach.

## Prevádzka

- `production-api-health.yml` po nasadení a každý pondelok kontroluje produkciu a otvára issues „Production API health check failing“ a „Production UI health check failing“. Výpadky externých API (ECB, World Bank, RPO, Open Charge Map) môžu byť prechodné.
- AI asistent (`/api/assistant`) beží iba s Cloudflare bindingom `AI`; bez neho vracia 503. Podrobnosti v `docs/AI-ASSISTANT-V3.8.md`. Voliteľný väčší model (`AI_MODEL`), Vectorize (`VECTORIZE`), overenie Search Console a partnerské odkazy (`src/data/partners.json`) popisuje `docs/RAST-A-AI-NASTAVENIA.md`.
- Repozitár nesmie obsahovať heslá, tokeny ani kľúče. Premenné patria do nastavení Cloudflare.
- Nemeň DNS, MX, nastavenia Cloudflare ani viditeľnosť repozitára bez výslovného súhlasu vlastníka.

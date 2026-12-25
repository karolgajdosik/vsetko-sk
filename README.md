# VŠETKO24.sk

Nezávislý slovenský portál s praktickými návodmi, kalkulačkami a osobným centrom na vybavovanie životných situácií (financie, auto, bývanie, úrady, dokumenty). Produkcia beží na **https://vsetko24.sk**.

Aktuálna verzia: **V10.2** (dizajn Graphite & Electric Blue, Bento úvodná stránka).

## Ako to funguje

- **Astro 5**, statický výstup (`output: 'static'`, `trailingSlash: 'always'`). Build vytvorí približne 153 stránok do `dist/`.
- **Cloudflare Pages Functions** v `functions/api/` obsluhujú niekoľko malých API endpointov (kurzy ECB, ukazovatele World Bank, register RPO, nabíjačky Open Charge Map, AI asistent).
- Osobné údaje používateľa (prípady, zmluvy, domácnosť, zálohy) sa ukladajú **iba lokálne v prehliadači**, zálohy sú šifrované. Portál nemá vlastnú databázu ani platené API.
- PWA: `public/manifest.webmanifest`, `public/pwa-worker.js`, offline stránka.

## Lokálne spustenie

Vyžaduje Node.js 22 a npm.

```bash
npm install
npm run dev        # vývojový server na http://localhost:4321
npm run build      # statický build do dist/
npm run preview    # náhľad buildu
```

API funkcie (`/api/*`) bežia iba na Cloudflare; lokálne ich `astro dev` neobsluhuje.

## Testy

```bash
npm test             # jednotkové testy, kontrola obsahu, SEO a pravidiel merge
npm run check:links  # interné odkazy (po npm run build)
```

Prehliadačové testy (`tests/*-browser.mjs`, `tests/browser-*.mjs`) potrebujú Playwright a spustený náhľad `dist/`. Presný postup je v `.github/workflows/validate.yml`.

## Nasadenie

Cloudflare Pages je napojený na GitHub a **každý push do `main` sa automaticky nasadí** na vsetko24.sk. Pull requesty dostanú preview adresu `*.pages.dev`.

Nastavenie v Cloudflare Pages: preset Astro, build `npm run build`, výstup `dist`, `NODE_VERSION=22`. Web Analytics je zapnuté priamo v Pages, token netreba. AI asistent potrebuje binding `AI` (Workers AI), pozri `docs/AI-ASSISTANT-V3.8.md`.

## GitHub Actions

| Workflow | Čo robí |
| --- | --- |
| `validate.yml` (Validate VSETKO24) | Na každom PR a pushi do `main`: `npm test`, build, odkazy, prehliadačové testy. |
| `auto-merge.yml` | Po úspešnej validácii PR ho automaticky zlúči (squash). PR, ktoré menia `.github/`, `scripts/`, `tests/`, `functions/`, `package.json`, `astro.config.mjs` alebo Cloudflare konfiguráciu, vyžadujú ručné zlúčenie. |
| `production-api-health.yml` | Po nasadení a každý pondelok o 6:20 UTC kontroluje produkčné stránky a API. Pri chybe otvorí issue, po náprave ho zavrie. |
| `v3-quality-audit.yml` | Prístupnosť (axe), oficiálne zdroje a výkon (Lighthouse) pri zmenách v `src/` alebo `public/`. |

## Obsah a dôveryhodnosť

- Návody odkazujú na oficiálne zdroje. Redakčný dátum **nie je právne overenie**.
- Neuvádzajú sa neoverené poplatky, lehoty ani právne tvrdenia.
- Prevádzkovateľ a kontakt sú v `src/data/site-operations.json`. Adresa `sukromie@vsetko24.sk` čaká na aktiváciu vo Websupporte.

## Dokumentácia

- `CLAUDE.md` – pravidlá a konvencie projektu (pre vývoj s Claude aj pre ľudí).
- `docs/` – aktuálne prevádzkové dokumenty (AI asistent, API, ochrana vetvy, SEO, otvorené prevádzkové úlohy).
- `docs/archive/` – staré poznámky k vydaniam 0.3 až V4, ponechané len pre históriu.

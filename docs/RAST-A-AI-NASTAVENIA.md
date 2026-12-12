# Search Console, partnerské odkazy a väčší AI model

Kód je pripravený tak, že sa nič nezmení, kým vlastník neurobí kroky nižšie. Ceny Cloudflare overené 8. 12. 2026 na developers.cloudflare.com.

## 1. Google Search Console a Bing Webmaster Tools

**Odporúčaný spôsob (bez zmeny kódu):**
1. Otvorte https://search.google.com/search-console a pridajte vlastníctvo typu **Doména** pre `vsetko24.sk`.
2. Google ponúkne overenie cez DNS. Pri Cloudflare zvoľte automatické overenie (prihlásite sa do Cloudflare a záznam TXT sa pridá sám), prípadne skopírujte TXT záznam a pridajte ho v Cloudflare → DNS. Iné DNS záznamy nemeňte.
3. V Search Console → Sitemapy odošlite `https://vsetko24.sk/sitemap.xml`.
4. Na https://www.bing.com/webmasters zvoľte **Import zo Search Console**, tým sa overí aj Bing.

**Náhradný spôsob (meta značka):** v Cloudflare Pages → vsetko-sk → Settings → Variables and Secrets (Production) pridajte `PUBLIC_GOOGLE_SITE_VERIFICATION` (hodnota `content` z meta značky Google) a prípadne `PUBLIC_BING_SITE_VERIFICATION`. Potom spustite nové nasadenie (Retry deployment). Značky sa vložia do hlavičky každej stránky.

## 2. Partnerské (affiliate) odkazy

Portál zobrazuje ponuky partnerov iba ak sú v `src/data/partners.json`. Súbor je prázdny, takže sa nič nezobrazuje.

1. Zaregistrujte sa ako publisher v slovensko-českej affiliate sieti, napríklad **Dognet** (dognet.sk) alebo **eHUB** (ehub.cz), prípadne priamo v partnerskom programe konkrétnej firmy.
2. Vyberte kampane v kategóriách, ktoré portál podporuje: povinné zmluvné poistenie, elektrina a plyn, hypotéky, sporenie. Pri finančných produktoch overte, že partner má licenciu NBS.
3. Pošlite zoznam: názov partnera, kategória, krátky popis ponuky a affiliate odkaz (https). Záznam do `partners.json` pridá Claude cez PR:
   ```json
   {"id":"partner-pzp","category":"pzp","name":"Názov","title":"Porovnanie PZP online","description":"Krátky popis.","url":"https://…","network":"Dognet"}
   ```
4. Ponuky sa zobrazia v príslušných návodoch s označením „Reklama · partnerské odkazy“, odkazy majú `rel="sponsored"`. Stránka `/partnerske-odkazy/` partnerov vypíše automaticky.

Portál kvôli partnerom nepridáva žiadne skripty ani cookies; affiliate siete merajú konverzie na vlastných stránkach po kliknutí.

## 3. Väčší AI model a Vectorize

### Očakávaná cena (Workers AI: 0,011 USD za 1 000 neurónov, 10 000 neurónov denne zadarmo)

Odhad na jednu otázku: približne 1 500 vstupných tokenov (otázka a podklady z portálu) a 300 výstupných.

| Model | Neuróny na otázku | Otázok denne zadarmo | Cena za 1 000 otázok nad limit |
| --- | --- | --- | --- |
| `@cf/meta/llama-3.1-8b-instruct-fp8-fast` (dnes) | ~17 | ~590 | ~0,19 USD |
| `@cf/google/gemma-3-12b-it` (odporúčaný) | ~62 | ~160 | ~0,68 USD |
| `@cf/mistralai/mistral-small-3.1-24b-instruct` | ~63 | ~160 | ~0,69 USD |
| `@cf/meta/llama-4-scout-17b-16e-instruct` | ~60 | ~165 | ~0,66 USD |
| `@cf/meta/llama-3.3-70b-instruct-fp8-fast` | ~101 | ~99 | ~1,11 USD |

- Na pláne **Workers Free** sa nič neplatí; po minutí denného limitu AI vráti chybu a asistent ukáže hlásenie o nedostupnosti.
- Na pláne **Workers Paid** (5 USD mesačne) sa spotreba nad limit účtuje podľa tabuľky.
- **Vectorize** (sémantické vyhľadávanie): 121 stránok × 1 024 rozmerov ≈ 0,12 mil. uložených rozmerov (zadarmo 5 mil.). Dotazy: zadarmo 30 mil. rozmerov mesačne, čo je približne 29 000 otázok mesačne. Embedding otázky (`@cf/baai/bge-m3`) stojí približne 0,03 neurónu, naplnenie indexu jednorazovo približne 30 neurónov.

### Zapnutie modelu
1. Cloudflare Pages → vsetko-sk → Settings → Variables and Secrets (Production) → pridajte `AI_MODEL` = `@cf/google/gemma-3-12b-it`.
2. Spustite nové nasadenie. Iné hodnoty, ako sú v tabuľke, kód ignoruje a použije pôvodný model.
3. Vypnutie: premennú zmažte a nasaďte znova.

### Zapnutie Vectorize
1. Vytvorte index (Cloudflare dashboard → Storage & Databases → Vectorize → Create, názov `vsetko24-catalog`, dimensions **1024**, metric **cosine**), alebo `npx wrangler vectorize create vsetko24-catalog --dimensions=1024 --metric=cosine`.
2. Pages → vsetko-sk → Settings → Bindings → Add → Vectorize index, názov premennej **VECTORIZE**, index `vsetko24-catalog`.
3. Vytvorte API token (My Profile → API Tokens → Create Custom Token) s oprávneniami **Workers AI: Read** a **Vectorize: Edit** pre váš účet.
4. V GitHub repozitári → Settings → Secrets and variables → Actions pridajte secrets `CLOUDFLARE_ACCOUNT_ID` a `CLOUDFLARE_API_TOKEN`.
5. V GitHub → Actions → „AI assistant vector index“ → Run workflow. Index sa potom obnoví sám pri každej zmene obsahu.
6. Nové nasadenie Pages, aby sa binding prejavil. Bez bindingu asistent funguje ako doteraz (vyhľadávanie podľa slov).

Kvalitu vyhľadávania stráži `tests/assistant-eval.test.mjs` (36 slovenských otázok).

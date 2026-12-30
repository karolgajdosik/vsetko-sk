import { checkV10Design } from './v10-design.mjs';
import { checkOfflineNavigation } from './v4-pwa-acceptance.mjs';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { checkV3Acceptance } from './v3-acceptance.mjs';
import { checkV4Tools } from './v4-tools-acceptance.mjs';
import { checkKeyboardAudit } from './keyboard-audit.mjs';
const browser=await chromium.launch({headless:true});
const base='http://127.0.0.1:4321';
try {
 for(const width of [320,375,430,768,1024,1280,1920]){
  const page=await browser.newPage({viewport:{width,height:900}});
  await page.goto(base+'/',{waitUntil:'networkidle'});
  assert.equal(await page.locator('#vr-svg path').count(),4,'Homepage ring must be visible without WebGL');
  const info=await page.evaluate(()=>{
   const nav=document.querySelector('#site-nav'),header=document.querySelector('.top'),tiles=document.querySelector('.home-sit-grid');
   const links=[...nav.querySelectorAll(':scope > a, :scope > details')];
   const rects=links.map(el=>el.getBoundingClientRect());
   return {scroll:document.documentElement.scrollWidth,viewport:innerWidth,headerHeight:header.getBoundingClientRect().height,
    navVisible:getComputedStyle(nav).display!=='none',rows:new Set(rects.map(r=>Math.round(r.top+r.height/2))).size,
    tilesColumns:tiles?getComputedStyle(tiles).gridTemplateColumns.split(' ').length:0};
  });
  assert.ok(info.scroll<=width+1,`Horizontal overflow at ${width}px: ${JSON.stringify(info)}`);
  if(width>760){assert.equal(info.rows,1,`Navigation wraps at ${width}px`);assert.ok(info.headerHeight<110,`Header too tall at ${width}px`)}
  if(width<=620)assert.equal(info.tilesColumns,1,`Homepage situations should stack at ${width}px`);
  if(width>=1024)assert.equal(info.tilesColumns,2,`Homepage situations should have two columns at ${width}px`);
  await page.screenshot({path:`layout-${width}.png`,fullPage:true});
  if(width<=430){
   const bottom=page.locator('.mobile-bottom-nav');
   assert.equal(await bottom.locator('a').count(),5,'Mobile dock must have five links');
   assert.ok(await bottom.isVisible(),'Mobile dock must be visible');
   await page.locator('#mobile-theme-toggle').click();
   assert.equal(await page.locator('#mobile-theme-toggle').getAttribute('aria-pressed'),'true','Mobile theme button state must be announced');
   assert.equal(await page.locator('html').getAttribute('data-theme'),'dark','Mobile theme switch must work');
   await page.locator('#mobile-theme-toggle').click();
   assert.equal(await page.locator('#mobile-theme-toggle').getAttribute('aria-pressed'),'false','Mobile theme button must reset');
   await page.locator('#mobile-font-up').click();
   const fontSize=await page.locator('html').evaluate(el=>parseInt(el.style.fontSize,10));
   assert.ok(fontSize>=110,'Mobile font increase must work');
   await page.locator('.mobile-menu-toggle').click();
   assert.equal(await page.locator('.mobile-menu-toggle').getAttribute('aria-expanded'),'true','Mobile menu should open');
   const shortcuts=page.locator('.mobile-core-links a');
   assert.deepEqual(await shortcuts.allTextContents(),['Financie','Auto','Úrady'],'Mobile menu must surface the three main topics');
   assert.ok(await shortcuts.first().isVisible(),'Core topic shortcuts must be visible in expanded mobile menu');
   const shortcutHeight=await shortcuts.first().evaluate(el=>el.getBoundingClientRect().height);
   assert.ok(shortcutHeight>=44,'Core topic shortcuts must be touch-friendly');
   await page.keyboard.press('Escape');
   assert.equal(await page.locator('.mobile-menu-toggle').getAttribute('aria-expanded'),'false','Escape closes mobile menu');
   assert.equal(await page.locator('.mobile-menu-toggle').getAttribute('aria-label'),'Otvoriť navigáciu','Closed menu must have accurate accessible label');
   await page.locator('.mobile-menu-toggle').click();
   await page.locator('main').click({position:{x:10,y:10}});
   assert.equal(await page.locator('.mobile-menu-toggle').getAttribute('aria-expanded'),'false','Outside click closes mobile menu');
   await page.evaluate(()=>{localStorage.removeItem('v24-theme');localStorage.removeItem('v24-font')});
  }
  await page.close();
 }
 for(const width of [320,375,430,768,1024]){
  const page=await browser.newPage({viewport:{width,height:850}});
  for(const route of ['/cisla-2027/','/cisla-2026/','/kalkulacky/','/navody/','/byvanie/','/moje-centrum/','/financie/','/auto/','/urady/','/ai/','/hladat/']){
   const response=await page.goto(base+route,{waitUntil:'domcontentloaded'});
   assert.equal(response.status(),200,`Broken page ${route}`);
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
   assert.ok(overflow<=1,`Horizontal overflow at ${width}px on ${route}: ${overflow}px`);
   if(width<=430)assert.ok(await page.locator('.mobile-bottom-nav').isVisible(),`Missing mobile dock on ${route}`);
  }
  await page.close();
 }
 // Homepage ring: wage slider, year switch, months and a complete quiz.
 {
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/',{waitUntil:'load'});
  const text=async selector=>(await page.locator(selector).textContent()).replace(/\s/g,'');
  assert.equal(await text('#vr-net'),'1138,20€');
  assert.doesNotMatch(await page.locator('main').innerText(),/NaN|undefined/);
  await page.locator('[data-year="2026"]').click();
  assert.equal(await text('#vr-net'),'1134,51€');
  await page.locator('[data-year="2027"]').click();
  await page.locator('#vr-gross').fill('972');
  assert.equal(await text('#vr-net'),'772,11€');
  await page.locator('#vr-t-year').click();
  const month=await page.locator('#vr-month').textContent();
  await page.locator('#vr-next').click();
  assert.notEqual(await page.locator('#vr-month').textContent(),month);
  assert.ok(await page.locator('#vr-tasks a').count()>=2);
  await page.locator('#vr-t-quiz').click();
  for(let i=0;i<8;i++){
   assert.equal(await page.locator('.vr-opts button').count(),3);
   await page.locator('.vr-opts button').first().click();
   assert.equal(await page.locator('.vr-opts .ok').count(),1,'Correct answer must be shown');
   await page.locator('.vr-next').click();
  }
  assert.match(await page.locator('#vr-quiz').textContent(),/Rozsvietili ste \d z 8/);
  assert.deepEqual(errors,[]);
  await page.close();
 }
 // End-to-end visitor journeys: homepage search, results and unknown query.
 {
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#search').fill('hypotéka');
  await page.locator('#search-form button[type="submit"]').click();
  await page.waitForURL(url=>url.pathname==='/hladat/' && url.searchParams.has('q'));
  assert.equal(await page.locator('#fulltext').inputValue(),'hypotéka','Search term must survive navigation');
  assert.equal(await page.locator('#fulltext').getAttribute('enterkeyhint'),'search','Mobile keyboard must offer search action');
  assert.equal(await page.locator('#fulltext').getAttribute('aria-controls'),'fulltext-results','Search must identify its results');
  const mobileSearch=await page.locator('#fulltext').evaluate(el=>({font:parseFloat(getComputedStyle(el).fontSize),height:el.getBoundingClientRect().height}));
  assert.ok(mobileSearch.font>=16,'Mobile search input must avoid iOS zoom');
  assert.ok(mobileSearch.height>=44,'Mobile search input must have usable touch target');
  const searchButtonHeight=await page.locator('#fulltext-form button').evaluate(el=>el.getBoundingClientRect().height);
  assert.ok(searchButtonHeight>=44,'Mobile search button must have usable touch target');
  assert.equal(await page.locator('#result-count').getAttribute('aria-live'),'polite','Result count must be announced accessibly');

  assert.ok(await page.locator('.finder-result').count()>0,'Known topic must return results');
  await page.locator('#fulltext').fill('zzzxqvnomatchunique');
  await page.locator('#fulltext-form button[type="submit"]').click();
  await page.waitForFunction(()=>document.querySelector('#no-match')?.hidden===false && document.querySelectorAll('.finder-result').length===0,null,{timeout:5000});
  assert.ok(await page.locator('#no-match').isVisible(),'No-match feedback must be visible');
  await page.close();
 }
 // Empty-result recovery in the two main topic hubs.
 for(const [route,search,reset,card] of [['/auto/','#auto-search','#auto-reset','.auto-topic'],['/urady/','#office-search','#office-reset','.office-guide']]){
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.goto(base+route,{waitUntil:'load'});
  await page.locator(search).fill('zzzxqvnomatchunique');
  assert.ok(await page.locator(reset).isVisible(),'Empty search must offer reset: '+route);
  await page.locator(reset).click();
  assert.equal(await page.locator(search).inputValue(),'','Reset must clear query: '+route);
  assert.ok(await page.locator(card).first().isVisible(),'Reset must restore topics: '+route);
  await page.close();
 }
 // RPO outage: cached results must be explicitly marked stale and the official link shown.
 {
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.route('**/api/rpo?ico=*',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({ico:'31333532',results:[{identifier:'31333532',name:'Previously verified company'}],checkedAt:'2026-10-30T08:00:00.000Z',stale:true,error:'Register is unavailable'})}));
  await page.goto(base+'/data/firmy/',{waitUntil:'load'});
  await page.locator('#ico').fill('31333532');
  await page.locator('#rpo-form button').click();
  await page.getByText('Previously verified company').waitFor({state:'visible'});
  assert.ok(await page.getByText('Previously verified company').isVisible(),'Cached company must remain visible');
  assert.match(await page.locator('#rpo-status').textContent(),/aktuálne neoverené údaje/,'Outage must clearly warn about stale records');
  assert.ok(await page.locator('#rpo-fallback').isVisible(),'Official RPO fallback must remain visible');
  await page.close();
 }
 // Backlog #86: mobile calculator touch targets and legible long results at 360-390px.
 for(const width of [360,390]){
  const page=await browser.newPage({viewport:{width,height:780}});
  for(const [route,inputSelector,value] of [
   ['/kalkulacky/splatka-uveru/','#calculator input[name="amount"]','999999999'],
   ['/kalkulacky/naklady-na-auto/','#km','200000']
  ]){
   await page.goto(base+route,{waitUntil:'load'});
   const controls=page.locator('.calculator-panel .budget input, .calculator-panel .budget select');
   assert.ok(await controls.count()>0,'Calculator controls missing: '+route);
   for(const control of await controls.all()){
    const dimensions=await control.evaluate(el=>({height:el.getBoundingClientRect().height,font:parseFloat(getComputedStyle(el).fontSize),right:el.getBoundingClientRect().right}));
    assert.ok(dimensions.height>=44,'Touch target below 44px at '+width+' on '+route);
    assert.ok(dimensions.font>=16,'Mobile input font below 16px at '+width+' on '+route);
    assert.ok(dimensions.right<=width+1,'Control exceeds viewport at '+width+' on '+route);
   }
   await page.locator(inputSelector).fill(value);
   const result=page.locator('.calculator-panel .result');
   assert.ok(await result.isVisible(),'Calculator result hidden on '+route);
   const metrics=await result.evaluate(el=>({right:el.getBoundingClientRect().right,font:parseFloat(getComputedStyle(el.querySelector('strong')).fontSize),scroll:document.documentElement.scrollWidth,viewport:innerWidth}));
   assert.ok(metrics.font>=22,'Result text too small at '+width+' on '+route);
   assert.ok(metrics.right<=width+1,'Result panel exceeds viewport at '+width+' on '+route);
   assert.ok(metrics.scroll<=metrics.viewport+1,'Horizontal overflow at '+width+' on '+route);
  }
  await page.close();
 }
 // Audit all calculator pages using real browser input events on mobile and desktop.
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:850}});
  for(const slug of ['splatka-uveru','refinancovanie','sporenie','zlozene-urocenie','inflacia','financna-rezerva','dostupnost-hypoteky','rozpocet-na-dovolenku','cena-cesty','cena-nabijania','ev-vs-benzin','leasing','odpis-hodnoty-auta','servisny-rozpocet','rocny-najazd']){
   const response=await page.goto(base+'/kalkulacky/'+slug+'/',{waitUntil:'load'});
   assert.equal(response.status(),200,'Calculator page missing: '+slug);
   const primary=page.locator('#primary-result');
   await assert.doesNotReject(()=>primary.waitFor({state:'visible'}));
   const before=await primary.textContent();
   assert.ok(before&&!before.endsWith('—'),'Calculator has no initial result: '+slug);
   const first=page.locator('#calculator input').first();
   const value=Number(await first.inputValue());
   await first.fill(String(value+100));
   const after=await primary.textContent();
   assert.notEqual(after,before,'Calculator does not update after input: '+slug);
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
   assert.ok(overflow<=1,'Calculator horizontal overflow: '+slug+' at '+width+'px');
  }
  await page.goto(base+'/kalkulacky/splatka-uveru/',{waitUntil:'load'});
  const calcInputs=page.locator('#calculator input');
  await calcInputs.first().fill('-100');
  assert.ok(await page.locator('#validation-message').isVisible(),'Invalid calculator input must show guidance');
  assert.equal(await calcInputs.first().getAttribute('aria-invalid'),'true','Invalid field must be announced');
  await calcInputs.first().fill('100000');
  assert.ok(await page.locator('#validation-message').isHidden(),'Corrected calculator input clears guidance');
  const yearsField=page.locator('#calculator input[name="years"]');
  await yearsField.fill('0');
  assert.ok(await page.locator('#validation-message').isVisible(),'Zero-year loan must be invalid');
  assert.equal(await yearsField.getAttribute('aria-invalid'),'true','Zero-year field must be announced as invalid');
  await yearsField.fill('5');
  assert.ok(await page.locator('#validation-message').isHidden(),'Valid loan duration must clear warning');
  await page.goto(base+'/kalkulacky/naklady-na-auto/',{waitUntil:'load'});
  const annual=page.locator('#annual');
  const initial=await annual.textContent();
  await page.locator('#type').selectOption('ev');
  assert.ok((await page.locator('label[for="consumption"]').textContent()).includes('kWh'),'EV consumption unit not updated');
  assert.notEqual(await annual.textContent(),initial,'Car costs do not update on drivetrain change');
  await page.locator('#km').fill('20000');
  assert.ok((await annual.textContent())!=='—','Car costs result missing after input');
  await page.locator('#km').fill('-10');
  assert.ok(await page.locator('#car-validation').isVisible(),'Invalid car mileage must show a warning');
  assert.equal(await annual.textContent(),'—','Invalid mileage must not produce a plausible result');
  await page.locator('#km').fill('20000');
  assert.ok(await page.locator('#car-validation').isHidden(),'Corrected mileage must clear the warning');
  assert.notEqual(await annual.textContent(),'—','Corrected mileage must recalculate');
  await page.close();
 }
 // Phase 3: essential user journeys in the three primary hubs.
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:850}});
  await page.goto(base+'/financie/',{waitUntil:'load'});
  const originalPayment=await page.locator('#payment').textContent();
  assert.ok(originalPayment&&!originalPayment.includes('—'),'Mortgage result must be calculated');
  await page.locator('#amount').fill('250000');
  assert.notEqual(await page.locator('#payment').textContent(),originalPayment,'Mortgage slider must recalculate');
  await page.locator('#income').fill('3000');
  await page.locator('#expenses').fill('2000');
  assert.ok((await page.locator('#balance').textContent()).includes('1 000')||(await page.locator('#balance').textContent()).replace(/\\s/g,'').includes('1000'),'Budget must show EUR 1000 balance');
  await page.goto(base+'/data/hypoteky-nbs/',{waitUntil:'load'});
  const mortgageLink=page.getByRole('link',{name:'Otvoriť kalkulačku'});
  await mortgageLink.click();
  await page.waitForURL(url=>url.pathname==='/financie/'&&url.hash==='#hypoteka');
  await page.goto(base+'/auto/',{waitUntil:'load'});
  assert.ok(await page.locator('a[href="/kalkulacky/naklady-na-auto/"]').count()>0,'Car costs tool must be discoverable');
  await page.locator('a[href="/kalkulacky/naklady-na-auto/"]').first().click();
  await page.waitForURL(url=>url.pathname==='/kalkulacky/naklady-na-auto/');
  assert.ok(await page.locator('#annual').isVisible(),'Car costs result must be visible');
  await page.goto(base+'/urady/',{waitUntil:'load'});
  const guide=page.locator('a[href="/navody/vybavenie-po-umrti/"]').first();
  assert.ok(await guide.isVisible(),'Office guide must be discoverable');
  await guide.click();
  await page.waitForURL(url=>url.pathname==='/navody/vybavenie-po-umrti/');
  assert.ok(await page.locator('h1').isVisible(),'Office guide heading must be visible');
  await page.close();
 }
 // Phase 4: real visitor flows, including zero-interest mortgage and negative budget.
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:850}});
  await page.goto(base+'/financie/',{waitUntil:'load'});
  await page.locator('#amount').fill('120000');
  await page.locator('#rate').fill('0');
  await page.locator('#years').fill('10');
  const payment=(await page.locator('#payment').textContent()).replace(/[^0-9,]/g,'');
  assert.ok(payment.startsWith('1000'),'Zero-interest mortgage must cost 1000 EUR monthly: '+payment);
  await page.locator('#income').fill('1000');
  await page.locator('#expenses').fill('1500');
  assert.ok((await page.locator('#balance').textContent()).includes('-500'),'Negative monthly budget must remain visible');
  await page.goto(base+'/hladat/?q='+encodeURIComponent('občiansky preukaz'),{waitUntil:'load'});
  assert.equal(await page.locator('#fulltext').inputValue(),'občiansky preukaz');
  assert.ok(await page.locator('.finder-result').count()>0,'Official-document query must return results');
  await page.locator('#fulltext').fill('neexistujucetema987654321');
  await page.locator('#fulltext-form button').click();
  assert.ok(await page.locator('#no-match').isVisible(),'Unknown search must show no-results message');
  await page.goto(base+'/kontakt/',{waitUntil:'load'});
  assert.ok(await page.getByRole('heading',{name:'Kontakt a spätná väzba'}).isVisible());
  assert.ok(await page.getByRole('link',{name:'Nahlásiť chybu na GitHube'}).isVisible(),'Feedback channel must be discoverable');
  assert.ok(await page.getByText('Hlásenie uvidia ľudia s prístupom do repozitára.',{exact:false}).isVisible(),'Private repository feedback visibility warning must be visible');
  await page.close();
 }
 await checkV10Design(browser, base);
 await checkV4Tools(browser, base);
 await checkV3Acceptance(browser, base);
 await checkKeyboardAudit(browser, base);
 await checkOfflineNavigation(browser, base);
 console.log('Browser layout and mobile interaction checks passed across 7 widths and 10 sections');
} finally {await browser.close()}


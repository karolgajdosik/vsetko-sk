import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

async function htmlFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  return (await Promise.all(entries.map(entry => entry.isDirectory()
    ? htmlFiles(join(directory, entry.name))
    : entry.name.endsWith('.html') ? [join(directory, entry.name)] : []))).flat();
}

export async function checkV10Design(browser, origin) {
  // Check the generated output of every route, including dynamic guides and 404.
  const files = await htmlFiles('dist');
  for (const file of files) {
    const html = await readFile(file, 'utf8');
    assert.match(html, /data-design="v10\.2"/, `${file}: missing current design`);
    if (!file.endsWith('pwa-offline.html')) {
      assert.match(html, /site\.css\?v=10\.\d+\.\d+/, `${file}: missing shared stylesheet`);
      assert.match(html, /orbit-header/, `${file}: missing shared navigation`);
      assert.match(html, /orbit-brand-mark/, `${file}: missing brand`);
    }
  }
  const routes = ['/', '/financie/', '/auto/', '/urady/', '/hladat/', '/moje-centrum/domacnost/', '/moje-centrum/kalendar/', '/kalkulacky/splatka-uveru/', '/navody/vybavenie-po-umrti/', '/404.html'];
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, colorScheme: 'light' });
  try {
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      for (const route of routes) {
        await page.goto(origin + route, { waitUntil: 'load' });
        for (const theme of ['light', 'dark']) {
          await page.evaluate(theme => { document.documentElement.dataset.theme = theme; }, theme);
          const info = await page.evaluate(() => ({
            overflow: document.documentElement.scrollWidth - innerWidth,
            headerHeight: document.querySelector('.orbit-header').getBoundingClientRect().height,
            header: getComputedStyle(document.querySelector('.orbit-header')).backgroundColor,
            body: document.body.dataset.design,
            headings: document.querySelectorAll('main h1').length,
          }));
          assert.ok(info.overflow <= 1, `${route} ${theme} ${width}: overflow ${info.overflow}`);
          assert.equal(info.body, 'v10.2', `${route}: wrong release`);
          // The header follows the theme: white in light mode, graphite in dark mode.
          assert.equal(info.header, theme === 'light' ? 'rgb(255, 255, 255)' : 'rgb(7, 12, 20)', `${route} ${theme}: shared header color`);
          assert.ok(info.headerHeight < 110, `${route} ${width}: header too tall`);
          assert.equal(info.headings, 1, `${route}: heading landmark`);
        }
      }
    }
    // Both navigation groups must be keyboard accessible, including their final links.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(origin + '/auto/');
    await page.locator('.mobile-menu-toggle').click();
    for (const [index, destination] of [[0, '/faq/'], [1, '/moje-centrum/']]) {
      const group = page.locator('.orbit-dropdown').nth(index);
      await group.locator('summary').press('Enter');
      const link = group.locator(`a[href="${destination}"]`);
      await link.focus();
      assert.ok(await link.isVisible(), `Menu destination ${destination} hidden`);
      await group.locator('summary').press('Enter');
    }
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.mobile-menu-toggle').getAttribute('aria-expanded'), 'false');
    // Enlarged text must reflow on the narrowest phone.
    await page.setViewportSize({ width: 320, height: 844 });
    await page.goto(origin + '/');
    await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '150% type causes horizontal overflow');
    console.log(`V10 design verified across ${files.length} HTML files and ${routes.length} representative routes, 4 widths, 2 themes.`);
  } finally { await page.close(); }
}

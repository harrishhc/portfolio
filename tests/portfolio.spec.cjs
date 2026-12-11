const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const routes = [...fs.readFileSync('index.html','utf8').matchAll(/<(?:article|section) class="view(?: active)?" id="view-([^"]+)"/g)].map(m => m[1]);
for (const width of [1440,768,390]) for (const lang of ['en','zh']) for (const route of routes) {
  test(`${route} ${lang} ${width}`, async ({page}, info) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewportSize({width,height:900});
    await page.goto('/#'+route);
    await page.locator('#btn-'+lang).click();
    const active = page.locator('#view-'+route);
    await expect(active).toBeVisible();
    await expect(page.locator('.view.active')).toHaveCount(1);
    await expect(page.locator('html')).toHaveAttribute('data-lang',lang);
    await page.evaluate(async () => { await document.fonts.ready; });
    const images = active.locator('img');
    for (const img of await images.all()) {
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate(e => e.complete && e.naturalWidth > 0)).toBe(true);
    }
    await page.evaluate(() => scrollTo(0,0));
    await page.screenshot({path:info.outputPath('page.png'),fullPage:true,animations:'disabled'});
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    const caps = await active.locator('p, figcaption, .block ul, .proj ul, .meta.single dd, .facts dd').evaluateAll(es => es.filter(e => e.getClientRects().length && getComputedStyle(e).maxWidth !== 'none').map(e => e.className || e.tagName));
    expect(caps).toEqual([]);
    expect(errors).toEqual([]);
  });
}
test('product pager and language persistence', async ({page}) => {
  await page.goto('/#product-omnieyes');
  await page.locator('#view-product-omnieyes .pager .next').click();
  await expect(page.locator('#view-system')).toBeVisible();
  await page.locator('#view-system .pager .next').click();
  await expect(page.locator('#view-earlier')).toBeVisible();
  await page.locator('#view-earlier .pager .prev').click();
  await expect(page.locator('#view-system')).toBeVisible();
  await page.locator('#view-system .pager .prev').click();
  await expect(page.locator('#view-product-omnieyes')).toBeVisible();
  await page.locator('#btn-zh').click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-lang','zh');
});
test('resume downloads', async ({page}) => {
  await page.goto('/#resume');
  for (const lang of ['en','zh']) {
    await page.locator('#btn-'+lang).click();
    const buttons = page.locator('#view-resume .resume-dl button[data-file]:visible');
    expect(await buttons.count()).toBeGreaterThan(0);
    for (const button of await buttons.all()) {
      const file = await button.getAttribute('data-file');
      const [download] = await Promise.all([page.waitForEvent('download'),button.click()]);
      expect(download.suggestedFilename()).toBe(file);
      expect(await download.failure()).toBeNull();
    }
  }
});

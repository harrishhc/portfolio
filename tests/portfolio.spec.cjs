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

const specRoutes = [
  'spec-prostate-panel', 'spec-colon-phrases', 'spec-colon-phrase-settings', 'spec-colon-history', 'spec-prostate-baseline'
];
test('work lists products without a standalone specifications grid', async ({page}) => {
  await page.goto('/#work');
  const work = page.locator('#view-work');
  await expect(work).toBeVisible();
  await expect(work.locator('#spec-cards, a[href^="#spec-"]')).toHaveCount(0);
  await expect(work.locator('a[href="#product-qc"] h3')).toHaveText('Slide QC');
  await expect(page.locator('#view-product-qc h1')).toHaveText('Slide QC');
  await expect(page.locator('#view-product-prostate h1')).toHaveText('Biopsy · Prostate');
});
test('specification deep links preserve return navigation', async ({page}) => {
  for (const route of specRoutes) {
    await page.goto('/#' + route);
    const view = page.locator('#view-' + route);
    await expect(view).toBeVisible();
    await expect(view.locator(':scope > a.back[href="#work"]')).toHaveCount(1);
    await expect(view.locator(':scope > .eyebrow a[href^="#product-"]')).toHaveCount(1);
  }
});
test('specification pagers follow case order in both directions', async ({page}) => {
  await page.goto('/#' + specRoutes[0]);
  for (const direction of ['next', 'prev']) {
    const step = direction === 'next' ? 1 : -1;
    let current = 0;
    for (let i = 0; i < specRoutes.length; i++) {
      await page.locator('.view.active .pager .' + direction).click();
      current = (current + step + specRoutes.length) % specRoutes.length;
      await expect(page.locator('#view-' + specRoutes[current])).toBeVisible();
    }
  }
});
const ticketTitles = [
  { en: '[DEMO][Prostate Biopsy] Review cancer classification and heatmaps in the Viewer AI Panel', zh: '[DEMO][Prostate Biopsy] 在 Viewer 檢視 Prostate Biopsy AI Panel 之癌症判定與熱圖' },
  { en: '[Colon Biopsy][Viewer] Clinical Quick Phrases', zh: '[Colon Biopsy][Viewer] 常用語句' },
  { en: '[Colon Biopsy][AI Settings] Manage Clinical Quick Phrases', zh: '[Colon Biopsy][AI Settings] 常用語句管理' },
  { en: '[Colon Biopsy] Viewing History', zh: '[Colon Biopsy] 檢視紀錄（History）' },
  { en: '[Prostate Biopsy][ML] Cancer Binary Classification Baseline', zh: '[Prostate Biopsy][ML] Cancer Binary Classification Baseline' }
];
test('original ticket titles and scenario bodies switch language', async ({page}) => {
  for (const [index, route] of specRoutes.entries()) {
    await page.goto('/#' + route);
    const view = page.locator('#view-' + route);
    for (const lang of ['zh', 'en']) {
      await page.locator('#btn-' + lang).click();
      const other = lang === 'en' ? 'zh' : 'en';
      await expect(view.locator('.' + other + ':visible')).toHaveCount(0);
      await expect(view.locator('h1 .' + lang)).toBeVisible();
      await expect(view.locator('.ticket-title > h3')).toHaveText('Ticket Title');
      const title = view.locator('.ticket-title > p');
      await expect(title).toBeVisible();
      await expect(title).toHaveText(ticketTitles[index][lang], { useInnerText: true });
      await expect(view.locator('.ticket-section h3').filter({hasText: /^Functional Requirements$/})).toHaveCount(1);
      await expect(view.locator('.ticket-section > h3').filter({hasText: /[\u3400-\u9fff]/})).toHaveCount(0);
      await expect(view.locator('.spec-scenario h4:visible').filter({hasText: /^Scenario [0-9]{2}$/})).toHaveCount([9, 7, 9, 5, 6][index]);
      await expect(view.locator('.spec-scenario p > .' + lang + ':visible')).toHaveCount(3 * [9, 7, 9, 5, 6][index]);
    }
  }
});

test('biopsy product pages link to their own specifications', async ({page}) => {
  const products = {
    colon: ['spec-colon-phrases', 'spec-colon-phrase-settings', 'spec-colon-history'],
    prostate: ['spec-prostate-panel', 'spec-prostate-baseline']
  };
  for (const [product, routes] of Object.entries(products)) {
    await page.goto('/#product-' + product);
    const links = page.locator('.view.active .related-specs a');
    await expect(links).toHaveCount(routes.length);
    const section = page.locator('#product-' + product + '-specifications');
    await expect(page.locator('.view.active .related-specs + .related h2')).toContainText('Decisions in this product');
    for (const route of routes) {
      await page.locator('.view.active .related-specs a[href="#' + route + '"]').click();
      await expect(page.locator('.view.active')).toHaveAttribute('id', 'view-' + route);
      await expect(page.locator('.view.active .ticket-title > p')).toHaveText(/\S/);
      const productBreadcrumb = page.locator('.view.active > .eyebrow a[href="#product-' + product + '"]');
      await expect(productBreadcrumb).toHaveText('Biopsy · ' + (product === 'colon' ? 'Colon' : 'Prostate'));
      await productBreadcrumb.click();
      await expect(page.locator('#view-product-' + product)).toBeVisible();
      await page.locator('#view-product-' + product + ' .related-specs a[href="#' + route + '"]').click();
      const returns = page.locator('.view.active a[href="#product-' + product + '-specifications"]');
      await expect(returns).toHaveCount(1);
      await returns.click();
      await expect(section).toBeFocused();
      await expect(section).toBeInViewport();
      await expect(page.locator('#view-product-' + product)).toBeVisible();
    }
  }
});

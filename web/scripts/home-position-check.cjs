const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(path.join(process.env.USERPROFILE, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const base = process.argv[2] || 'http://127.0.0.1:5180/';
const key = 'zhuanxiang-home-position-v1';
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: path.join(process.env.USERPROFILE, 'AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe') });
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    await page.addInitScript(() => localStorage.setItem('zhuanxiang-welcome-v1', '1'));
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const settle = async () => {
      await page.locator('.flow-route').waitFor();
      await page.waitForFunction(() => !document.querySelector('#main').classList.contains('home-position-restoring'));
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    };
    const clickHeader = async (name, targetPage = page) => {
      const box = await targetPage.locator(`.header [data-nav="${name}"]`).boundingBox();
      await targetPage.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    };
    const position = () => page.evaluate(() => ({ y: scrollY, categories: document.querySelector('#transfer-categories').open, expanded: [...document.querySelectorAll('.phase-card')].map(el => el.classList.contains('expanded')) }));
    const same = (before, after) => { assert(Math.abs(before.y - after.y) < 2, `Position ${before.y} -> ${after.y}`); assert.deepEqual(before.expanded, after.expanded); assert.equal(before.categories, after.categories); };
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(base + '#/majors');
      await page.locator('.major-card').first().waitFor();
      await page.evaluate(key => localStorage.removeItem(key), key);
      await page.goto(base + '?memory-case=' + width + '#/flow'); await settle();
      assert.equal(await page.evaluate(() => scrollY), 0);
      await page.evaluate(() => {
        document.querySelector('#phase-toggle-1').click();
        document.querySelector('#transfer-categories').open = true;
        const step = document.querySelectorAll('.flow-nodes>li')[5];
        window.scrollTo({ top: step.getBoundingClientRect().top + scrollY - 150, behavior: 'instant' });
      });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
      await page.waitForTimeout(200);
      const before = await position();
      assert(before.y > 1000);
      await clickHeader('majors');
      await page.locator('.major-card').first().waitFor();
      assert.equal(await page.evaluate(() => scrollY), 0);
      await clickHeader('flow'); await settle();
      same(before, await position());
      await page.evaluate(() => document.querySelector('.flow-route a[href="#/majors"]').click());
      await page.locator('#college-filter').waitFor();
      await page.goBack(); await settle();
      same(before, await position());
      await page.reload(); await settle();
      same(before, await position());
      await page.evaluate(() => document.querySelector('#phase-4').scrollIntoView({ behavior: 'instant', block: 'start' }));
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
      const lower = await position();
      await clickHeader('compare');
      await page.locator('#comparison-result').waitFor();
      await clickHeader('flow'); await settle();
      same(lower, await position());
      await page.evaluate(() => document.querySelector('[data-jump-phase="0"]').click());
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
      assert(await page.locator('#phase-0').evaluate(el => el.getBoundingClientRect().top >= 0));
      console.log(`PASS ${width}px: menu return, in-flow link/back, refresh, collapsed phases, expanded categories, lower-page return and explicit phase jump`);
    }
    // A slow response for a page left behind must not reset the restored home.
    await page.evaluate(() => window.scrollTo({ top: 1700, behavior: 'instant' }));
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
    const beforeRace = await position();
    await page.route('**/data/plans/*.json', async route => {
      await new Promise(resolve => setTimeout(resolve, 250));
      await route.continue();
    });
    const catalog = await fetch(base + 'data/catalog.json').then(r => r.json());
    const raceSource = catalog.plans.find(p => p.name === '土木工程' && p.track === '普通培养');
    const raceTarget = catalog.plans.find(p => p.name === '法学' && p.track === '普通培养');
    await page.evaluate(hash => { location.hash = hash; }, `#/compare?source=${raceSource.id}&target=${raceTarget.id}`);
    await page.locator('.loading').waitFor();
    await page.evaluate(() => { location.hash = '#/flow'; });
    await settle();
    await page.waitForTimeout(350);
    same(beforeRace, await position());
    await page.unroute('**/data/plans/*.json');
    // Browser storage failure must retain working in-memory return behavior.
    const blocked = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    blocked.on('pageerror', error => errors.push(error.message));
    await blocked.addInitScript(() => { Storage.prototype.getItem = Storage.prototype.setItem = () => { throw new Error('Storage blocked'); }; });
    await blocked.goto(base + '#/flow');
    await blocked.locator('.flow-route').waitFor();
    if (await blocked.locator('#welcome-dialog').evaluate(element => element.open)) await blocked.locator('#welcome-skip').click();
    await blocked.evaluate(() => window.scrollTo({ top: 1300, behavior: 'instant' }));
    await blocked.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
    await clickHeader('sources', blocked);
    await blocked.locator('#source-query').waitFor();
    await clickHeader('flow', blocked);
    await blocked.waitForFunction(() => document.querySelector('.flow-route') && !document.querySelector('#main').classList.contains('home-position-restoring'));
    assert(Math.abs(await blocked.evaluate(() => scrollY) - 1300) < 2);
    await blocked.close();
    assert.deepEqual(errors, []);
    console.log('PASS delayed-route race, unavailable storage fallback, and zero page errors.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require(path.join(process.env.USERPROFILE, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const base = process.argv[2] || 'http://127.0.0.1:5173/';
const out = path.resolve(__dirname, '../test-results');

(async () => {
  await fs.mkdir(out, { recursive: true });
  const { visibleCatalog } = await import('../src/plan-visibility.js');
  const rawCatalog = await fetch(base + 'data/catalog.json').then(response => response.json());
  const catalog = visibleCatalog(rawCatalog);
  const browser = await chromium.launch({ headless: true, executablePath: path.join(process.env.USERPROFILE, 'AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe') });
  const results = { checks: [], findings: [], pageErrors: [], failedResources: [], dimensions: [], plans: [] };
  const pass = text => { results.checks.push(text); console.log('PASS ' + text); };
  const finding = (name, passed, detail) => { const result = { name, passed, detail }; if (!passed) results.findings.push(result); console.log(JSON.stringify(result)); };
  async function context(options = {}) {
    const instance = await browser.newContext({ reducedMotion: 'reduce', ...options });
    await instance.addInitScript(() => localStorage.setItem('zhuanxiang-welcome-v1', '1'));
    return instance;
  }
  try {
    const instance = await context({ viewport: { width: 1440, height: 1000 } });
    const page = await instance.newPage();
    page.on('pageerror', error => results.pageErrors.push(error.message));
    page.on('response', response => { if (response.status() >= 400 && !response.url().includes('/api/')) results.failedResources.push({ status: response.status(), url: response.url() }); });
    async function go(route, heading = 'h1') {
      await page.goto(base + route);
      await page.locator('#main ' + heading).first().waitFor();
      await page.locator('#main .loading').waitFor({ state: 'detached' });
    }
    await go('#/majors');
    await page.locator('.skip-link').focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(100);
    finding('跳到主要内容应保留当前页面', page.url().endsWith('#/majors') && await page.locator('#main').evaluate(element => element === document.activeElement), page.url());
    await go('#/history');
    finding('已移除的完整历史数据页面应退回流程', page.url().endsWith('#/flow'), page.url());

    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 950 });
      for (const theme of ['light', 'dark']) {
        await page.locator(`[data-theme-choice="${theme}"]`).click();
        for (const route of ['#/flow', '#/majors', '#/majors?view=courses', '#/majors?id=' + catalog.plans[0].id, '#/compare', '#/compare?mode=personal', '#/sources', '#/saved', '#/physics-lab-replacement']) {
          await go(route);
          const dimension = await page.evaluate(() => ({ page: location.hash, width: innerWidth, contentWidth: document.documentElement.scrollWidth, theme: document.documentElement.dataset.theme }));
          results.dimensions.push(dimension);
          assert(dimension.contentWidth <= width + 1, JSON.stringify(dimension));
          assert.equal(await page.locator('#main .recovery').count(), 0, route);
          const unnamed = await page.locator('#main button, #main input:not([type=hidden]), #main select, #main textarea').evaluateAll(elements => elements.filter(element => {
            if (!element.checkVisibility()) return false;
            const label = element.getAttribute('aria-label') || element.getAttribute('aria-labelledby') || element.innerText || element.title || [...(element.labels || [])].map(label => label.textContent).join('');
            return !label.trim();
          }).map(element => element.outerHTML.slice(0, 180)));
          assert.deepEqual(unnamed, [], 'Unnamed controls at ' + route);
        }
        await go('#/majors');
        await page.screenshot({ path: path.join(out, `audit-majors-${width}-${theme}.png`) });
      }
      pass(`${width}px light/dark: 9 routes, named controls and no horizontal overflow`);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.locator('[data-theme-choice="light"]').click();
    for (const plan of catalog.plans) {
      await go('#/majors?id=' + plan.id);
      const title = await page.locator('#main h1').textContent();
      assert(title.includes(plan.name), plan.name + ': ' + title);
      assert.equal(await page.locator('#main .recovery').count(), 0, plan.name);
      const rows = await page.locator('#plan-courses tbody tr').count();
      assert(rows > 0, plan.name);
      results.plans.push({ id: plan.id, name: plan.name, rows });
    }
    pass(`${catalog.plans.length} visible curriculum pages render successfully`);
    for (let start = 0; start < rawCatalog.plans.length; start += 6) {
      await Promise.all(rawCatalog.plans.slice(start, start + 6).map(async plan => {
        assert(plan.localPdf, plan.name + ' missing PDF');
        const response = await fetch(new URL(plan.localPdf, base), { method: 'HEAD' });
        assert.equal(response.status, 200, plan.name);
        assert.match(response.headers.get('content-type'), /application\/pdf/);
        assert(Number(response.headers.get('content-length')) > 100, plan.name);
      }));
    }
    pass(`${rawCatalog.plans.length} original curriculum PDF downloads respond correctly`);

    const direct = await context({ viewport: { width: 390, height: 844 } });
    const directPage = await direct.newPage();
    await directPage.goto(base + '#/physics-lab-replacement');
    await directPage.locator('.physics-lab-back').click();
    await directPage.locator('#flow-replacement-rules').waitFor({ state: 'attached' });
    await directPage.waitForTimeout(120);
    const back = await directPage.locator('#flow-replacement-rules').evaluate(element => ({ open: element.open, top: element.getBoundingClientRect().top, height: innerHeight }));
    finding('直接打开大物页面后返回应定位课程替换规则', back.open && back.top >= 0 && back.top < back.height, back);
    await direct.close();

    const first = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const firstPage = await first.newPage();
    await firstPage.goto(base + '#/flow');
    await firstPage.locator('#welcome-dialog[open]').waitFor();
    await firstPage.locator('#welcome-choose-major').click();
    await firstPage.locator('#my-major-dialog[open]').waitFor();
    const cs = catalog.plans.find(plan => plan.name === '计算机科学与技术' && plan.track === '普通培养');
    await firstPage.locator('#profile-college').selectOption(cs.college);
    await firstPage.locator('#profile-plan').selectOption(cs.id);
    await firstPage.getByRole('button', { name: '保存我的专业', exact: true }).click();
    await firstPage.locator('[data-nav="compare"]').click();
    await firstPage.waitForFunction(id => document.querySelector('#source-plan')?.value === id, cs.id);
    assert.equal(await firstPage.locator('#welcome-dialog').evaluate(element => element.open), false);
    await first.close();
    pass('First visit notice, profile setup and automatic comparison source work on mobile');

    assert.deepEqual(results.pageErrors, []);
    assert.deepEqual(results.failedResources, []);
    assert.deepEqual(results.findings, [], 'Navigation regression checks failed');
    pass('Zero browser exceptions and failed static resources');
  } finally {
    await fs.writeFile(path.join(out, 'site-audit-results.json'), JSON.stringify(results, null, 2));
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

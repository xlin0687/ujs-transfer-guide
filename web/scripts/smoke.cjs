const path = require('node:path');
const fs = require('node:fs/promises');
const assert = require('node:assert/strict');
let playwright;
try { playwright = require('playwright'); } catch { playwright = require(path.join(process.env.USERPROFILE, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const base = process.argv[2] || 'http://127.0.0.1:5173/';

(async () => {
  const out = path.resolve(__dirname, '../test-results');
  await fs.mkdir(out, { recursive: true });
  const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH || (process.platform === 'win32' ? path.join(process.env.USERPROFILE, 'AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe') : undefined);
  const browser = await playwright.chromium.launch({ headless: true, executablePath });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1050 }, acceptDownloads: true });
  await context.addInitScript(() => { try { localStorage.setItem('zhuanxiang-welcome-v1', '1'); } catch {} });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const checks = [];
  async function go(hash) {
    const target = base + hash;
    const sameDocument = page.url().split('#')[0] === target.split('#')[0];
    if (sameDocument) await page.evaluate(value => { location.hash = value; }, hash);
    else await page.goto(target);
    await page.locator('.loading').waitFor({ state: 'detached' }).catch(() => {});
    await page.waitForTimeout(120);
  }
  async function check(name, fn) { await fn(); checks.push(name); console.log('PASS ' + name); }
  try {
    const { visibleCatalog } = await import('../src/plan-visibility.js');
    const catalog = visibleCatalog(await (await fetch(base + 'data/catalog.json')).json());
    const cs = catalog.plans.find(p => p.name === '计算机科学与技术' && p.track === '普通培养');
    await go('#/flow');
    await check('flow is the default first navigation and exposes five phases', async () => {
      assert.equal(await page.locator('.timeline-step').count(), 5);
      await page.getByRole('heading', { name: /想转专业/ }).waitFor();
      assert.equal(await page.locator('nav a').first().textContent(), '转专业流程');
    });
    await check('current phase selection survives reload', async () => {
      await page.locator('[data-flow-stage="2"]').click();
      await page.reload();
      await page.locator('[data-flow-stage="2"]').waitFor();
      assert.equal(await page.locator('[data-flow-stage="2"]').getAttribute('aria-pressed'), 'true');
    });
    await page.screenshot({ path: path.join(out, 'desktop-flow.png'), fullPage: true });
    await go('#/majors');
    await check('all supplied plans are browsable and name search works', async () => {
      assert.equal(await page.locator('.major-card').count(), catalog.plans.length);
      await page.locator('#major-search').fill('计算机科学与技术');
      assert.ok(await page.locator('.major-card').count() >= 1);
      const titles = await page.locator('.major-card .major-title h2').allInnerTexts();
      assert.ok(titles.length > 0 && titles.every(title => title.includes('计算机科学与技术')));
      await page.locator('[data-favorite]').first().click();
      assert.equal(await page.locator('[data-favorite]').first().getAttribute('aria-pressed'), 'true');
    });
    await check('global course lookup searches actual course arrangements', async () => {
      await page.locator('#course-tab').click(); await page.locator('#course-query').fill('高等数学');
      await page.getByRole('button', { name: '搜索课程', exact: true }).click();
      await page.locator('#course-results tbody tr').first().waitFor();
      assert.ok(await page.locator('#course-results tbody tr').count() > 5);
    });
    await check('course search returns to plans and preserves professional filters', async () => {
      assert.match(page.url(), /view=courses/);
      await page.locator('#major-tab').click();
      await page.locator('#major-search').waitFor();
      assert.equal(await page.locator('#major-search').inputValue(), '计算机科学与技术');
      assert.ok(await page.locator('.major-card').count() >= 1);
      await page.locator('#course-tab').click();
      await page.locator('#course-query').waitFor();
      assert.equal(await page.locator('#course-query').inputValue(), '高等数学');
      await page.locator('#course-results tbody tr').first().waitFor();
      await page.locator('#major-tab').click();
      await page.locator('#major-search').waitFor();
    });
    await check('course view supports browser back, forward and reload', async () => {
      await page.locator('#course-tab').click();
      await page.locator('#course-query').waitFor();
      await page.goBack(); await page.locator('#major-search').waitFor();
      await page.goForward(); await page.locator('#course-query').waitFor();
      await page.reload(); await page.locator('#course-query').waitFor();
      assert.equal(await page.locator('.tabs .active').textContent(), '全校课程检索');
      await page.locator('#major-tab').click(); await page.locator('#major-search').waitFor();
      await page.locator('#major-search').fill('');
      assert.equal(await page.locator('.major-card').count(), catalog.plans.length);
    });
    await go('#/majors?id=' + cs.id);
    await check('plan term filter and source links are functional', async () => {
      await page.locator('#semester-filter').waitFor({ timeout: 20000 });
      await page.locator('#semester-filter').selectOption('1');
      await page.locator('#nature-filter').selectOption('必修');
      assert.ok(await page.locator('#plan-courses tbody tr').count() > 0);
      assert.ok(await page.locator('#plan-courses a[href*=".pdf"]').count() > 0);
    });
    await page.screenshot({ path: path.join(out, 'desktop-courses.png'), fullPage: true });
    await go('#/compare');
    await check('planned comparison produces actual result rows', async () => {
      assert.ok(await page.locator('#diff-table tbody tr').count() > 0);
      await page.locator('[data-status="pending"]').click();
      await page.locator('[data-status="all"]').click();
    });
    await page.screenshot({ path: path.join(out, 'desktop-compare.png'), fullPage: true });
    await check('personal mode starts with no assumed passed courses', async () => {
      await page.locator('[data-mode="personal"]').click();
      await page.locator('#passed-table').waitFor();
      assert.equal(await page.locator('#passed-table input:checked').count(), 0);
      assert.match(await page.locator('#passed-count').textContent(), /0/);
      await page.locator('#passed-search').fill('17610001');
      await page.locator('[data-passed]').first().check();
      assert.match(await page.locator('#passed-count').textContent(), /1/);
      assert.match(await page.locator('[data-status="matched"]').textContent(), /1/);
    });
    await check('report download carries assumptions and computed records', async () => {
      const downloadPromise = page.waitForEvent('download');
      await page.locator('#export-report').click();
      const download = await downloadPromise;
      const report = JSON.parse(await fs.readFile(await download.path(), 'utf8'));
      assert.equal(report.officialRecognition, false);
      assert.equal(report.mode, '个人已修课程');
      assert.ok(report.rows.length > 0);
    });
    await check('comparison save appears in personal records', async () => {
      await page.locator('#save-comparison').click();
      await go('#/saved');
      assert.equal(await page.locator('[data-remove-comparison]').count(), 1);
    });
    await check('removed FAQ links return to the flow page', async () => {
      await go('#/faq?q=' + encodeURIComponent('全年排名没公布'));
      await page.locator('#timeline-heading').waitFor();
      assert.equal(await page.locator('[data-nav=faq],.home-faq,[data-flow-faq],a[href^="#/faq"]').count(), 0);
    });
    await check('official curriculum sources share one entry to the major library', async () => {
      await go('#/sources'); await page.locator('#source-category').selectOption('培养方案');
      assert.equal(await page.locator('.sources-list article').count(), 1);
      assert.equal(await page.getByRole('link', { name: '查看培养方案' }).getAttribute('href'), '#/majors?favorites=0');
      await page.locator('#source-query').fill(cs.name);
      assert.equal(await page.locator('.sources-list article').count(), 1);
      await page.getByRole('link', { name: '查看培养方案' }).click();
      await page.locator('#major-search').waitFor();
    });
    await check('course guide is not exposed as a separate page', async () => {
      await go('#/guide');
      await page.locator('#timeline-heading').waitFor();
      assert.equal(await page.locator('#guide-search,.guide-item').count(), 0);
    });
    await check('assistant answers with model when configured, otherwise falls back to sources', async () => {
      const configured = await page.evaluate(async () => (await (await fetch('/api/health')).json()).aiConfigured);
      await page.locator('#assistant-launch').click();
      await page.locator('#ask-input').fill('全年排名没公布，现在能准备什么？');
      await page.locator('#ask-form button[type=submit]').click();
      if (configured) {
        await page.locator('#assistant-result .assistant-answer').waitFor({ timeout: 60000 });
        const text = await page.locator('#assistant-result .assistant-answer').innerText();
        assert.ok(text.length > 20, '模型回答过短');
        assert.equal(await page.locator('#assistant-result .assistant-fallback').count(), 0, '模型调用失败并回退到资料问答');
        assert.ok(!text.includes('未连接模型服务'));
      } else {
        await page.locator('#assistant-result .notice').waitFor();
        assert.ok(await page.locator('#assistant-result .faq-item').count() > 0);
      }
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#assistant').evaluate(el => el.open), false);
      assert.equal(await page.locator('#assistant-launch').evaluate(el => el === document.activeElement), true);
    });
    await check('unknown plan displays recovery instead of crashing', async () => {
      await go('#/majors?id=not-a-plan');
      await page.getByRole('heading', { name: '这份资料暂时未能打开' }).waitFor();
      assert.ok(await page.locator('#retry').count());
    });
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const hash of ['#/flow', '#/majors', '#/majors?view=courses', '#/compare', '#/compare?mode=personal', '#/sources', '#/saved']) {
        await go(hash);
        await check(`${width}px ${hash} has no body overflow`, async () => {
          const dimensions = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, viewport: innerWidth }));
          assert.ok(dimensions.scroll <= dimensions.viewport + 1, JSON.stringify(dimensions));
        });
      }
      if (width === 390) {
        await go('#/flow'); await page.screenshot({ path: path.join(out, 'mobile-flow.png'), fullPage: true });
        await go('#/compare'); await page.screenshot({ path: path.join(out, 'mobile-compare.png'), fullPage: true });
      }
    }
    await check('keyboard focus is visible and primary actions have adequate contrast', async () => {
      await go('#/flow');
      await page.locator('.intro-links .btn.primary').focus();
      const styles = await page.locator('.intro-links .btn.primary').evaluate(el => { const s = getComputedStyle(el); return { outline: s.outlineWidth, shadow: s.boxShadow, background: s.backgroundColor, color: s.color, height: el.getBoundingClientRect().height }; });
      assert.notEqual(styles.outline, '0px'); assert.ok(styles.height >= 44);
      const luminance = rgb => { const v=rgb.match(/[\d.]+/g).slice(0,3).map(Number).map(c=>{c/=255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;});return .2126*v[0]+.7152*v[1]+.0722*v[2]; };
      const a=luminance(styles.background),b=luminance(styles.color);
      assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5);
      assert.notEqual(styles.background, 'rgba(0, 0, 0, 0)');
    });
    assert.deepEqual(errors, []);
    await fs.writeFile(path.join(out, 'browser-results.json'), JSON.stringify({ base, checks, errors, status: 'passed' }, null, 2));
    console.log(JSON.stringify({ checks: checks.length, pageErrors: errors.length, screenshots: out }));
  } catch(error) { await page.screenshot({path:path.join(out,'failure.png'),fullPage:true}).catch(()=>{}); throw error; }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });


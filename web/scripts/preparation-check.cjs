const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { chromium } = require(path.join(process.env.USERPROFILE, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const base = (process.argv[2] || 'http://127.0.0.1:5173/').replace(/\/?$/, '/');
const output = path.resolve(__dirname, '../test-results/preparation');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

(async () => {
  await fs.mkdir(output, { recursive: true });
  const manifest = await fetch(base + 'files/preparation/catalog.json').then(response => response.json());
  const catalog = await fetch(base + 'data/catalog.json').then(response => response.json());
  const results = { checks: [], layouts: [], errors: [], failedResources: [] };
  const pass = message => { results.checks.push(message); console.log('PASS ' + message); };
  assert.equal(manifest.files.length, 8);
  assert.equal(manifest.files.filter(file => file.format === 'pdf').length, 7);
  for (const file of manifest.files) {
    const head = await fetch(new URL(file.url, base), { method: 'HEAD' });
    assert.equal(head.status, 200, file.title);
    assert.equal(Number(head.headers.get('content-length')), file.bytes);
    assert.match(head.headers.get('content-type'), file.format === 'pdf' ? /^application\/pdf/ : /^application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document/);
    const bytes = Buffer.from(await fetch(new URL(file.url, base)).then(response => response.arrayBuffer()));
    assert.equal(digest(bytes), file.sha256, file.title);
    assert.equal(bytes.subarray(0, file.format === 'pdf' ? 4 : 2).toString(), file.format === 'pdf' ? '%PDF' : 'PK');
  }
  pass('All 8 original documents serve with matching bytes, SHA-256, signatures and file types.');

  const browser = await chromium.launch({ headless: true, executablePath: path.join(process.env.USERPROFILE, 'AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe') });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  await context.addInitScript(() => localStorage.setItem('zhuanxiang-welcome-v1', '1'));
  const page = await context.newPage();
  const automaticallyRequestedFiles = [];
  page.on('pageerror', error => results.errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400) results.failedResources.push({ url: response.url(), status: response.status() }); });
  page.on('request', request => { if (/\/files\/preparation\/[^/]+\.(pdf|docx)(?:$|\?)/.test(request.url())) automaticallyRequestedFiles.push(request.url()); });
  async function go(route, marker) {
    await page.goto(base + route);
    await page.locator(marker).first().waitFor();
    await page.locator('#main .loading').waitFor({ state: 'detached' });
  }
  try {
    await go('#/preparation?subject=computing', '.preparation-file');
    assert.equal(await page.locator('.preparation-file').count(), 8);
    assert.equal(await page.locator('.preparation-file a[target="_blank"]').count(), 7);
    assert.equal(await page.locator('.preparation-file a[download]').count(), 8);
    for (const file of manifest.files) {
      const row = page.locator(`[data-resource="${file.id}"]`);
      assert.equal(await row.locator('h3').textContent(), file.title);
      assert.equal(await row.locator('a[download]').getAttribute('download'), file.fileName);
      if (file.format === 'pdf') assert.equal(await row.locator('a[target="_blank"]').getAttribute('href'), file.url);
    }
    pass('All files have their actual titles, sizes and working preview/download entries; Word offers download.');

    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: width < 500 ? 844 : 1000 });
      for (const theme of ['light', 'dark']) {
        await page.locator(`[data-theme-choice="${theme}"]`).click();
        {
          const topic = 'computing';
          const dimensions = await page.evaluate(() => ({ width: innerWidth, contentWidth: document.documentElement.scrollWidth, route: location.hash, theme: document.documentElement.dataset.theme }));
          results.layouts.push(dimensions);
          assert(dimensions.contentWidth <= width + 1, JSON.stringify(dimensions));
          assert.equal(await page.locator('#main .recovery').count(), 0);
          assert.equal(await page.locator('#main h1').textContent(), '笔试备考资料');
          assert.equal(await page.locator('.preparation-tabs, .preparation-math-guide, a[href="#/preparation?subject=math"]').count(), 0);
          assert.equal(await page.locator('.preparation-interview').count(), 0);
          if (width === 1440 && theme === 'light') await page.screenshot({ path: path.join(output, `desktop-${topic}.png`), fullPage: true });
          if (width === 390 && theme === 'dark') await page.screenshot({ path: path.join(output, `mobile-${topic}.png`), fullPage: true });
        }
      }
    }
    assert.deepEqual(automaticallyRequestedFiles, []);
    assert.equal(results.layouts.length, 8);
    pass('8 combinations of width and theme have no horizontal overflow; only computing is shown and documents load only on request.');

    await go('#/preparation?subject=math', '.preparation-file');
    assert.equal(await page.locator('.preparation-math-guide').count(), 0);
    assert.equal(await page.locator('.preparation-file').count(), 8);
    await page.reload();
    await page.locator('.preparation-file').first().waitFor();
    for (const route of ['#/preparation', '#/preparation?subject=unknown', '#/preparation?subject=interview']) {
      await go(route, '.preparation-file');
      assert.equal(await page.locator('.preparation-tabs, .preparation-math-guide, .preparation-interview').count(), 0);
      assert.equal(await page.locator('.preparation-file').count(), 8);
      assert.equal(await page.locator('#main h1').textContent(), '笔试备考资料');
      assert.match(await page.title(), /^笔试备考资料/);
    }
    await go('#/preparation?subject=computing', '.preparation-file');
    const computingText = await page.locator('#main').textContent();
    for (const privateText of ['@楠', '3.81', '19 分', '27 学分']) assert(!computingText.includes(privateText));
    assert.equal(await page.locator('a[href="https://www.bilibili.com/video/BV1YmTd6PEYJ/"]').count(), 1);
    pass('Computing resources survive refresh; default, unknown, legacy math and interview links show only computing.');

    const cs = catalog.plans.find(plan => plan.name === '计算机科学与技术' && plan.track === '普通培养');
    const mechanical = catalog.plans.find(plan => plan.name === '机械设计制造及其自动化' && plan.track === '普通培养');
    const computingNames = ['计算机科学与技术', '软件工程', '通信工程', '物联网工程', '信息安全', '智能科学与技术'];
    const computingPlans = computingNames.map(name => catalog.plans.find(plan => plan.name === name && plan.track === '普通培养'));
    assert(computingPlans.every(Boolean), 'All six computing-exam majors must exist in the catalog.');
    const intelligence = computingPlans.find(plan => plan.name === '智能科学与技术');
    const communication = computingPlans.find(plan => plan.name === '通信工程');
    await go('#/majors?id=' + cs.id, '#plan-exams');
    assert.equal(await page.locator('.plan-exam-item[open]').count(), 0);
    assert.equal(await page.locator('.exam-preparation-link[href="#/preparation?subject=math"]').count(), 0);
    await page.locator('.exam-preparation-links .exam-preparation-link[href="#/preparation?subject=computing"]').click();
    await page.locator('.preparation-file').first().waitFor();
    for (const plan of computingPlans) {
      await go('#/majors?id=' + plan.id, '#plan-exams');
      assert.deepEqual(await page.locator('.exam-preparation-links a').evaluateAll(links => links.map(link => link.getAttribute('href'))), ['#/preparation?subject=computing'], plan.name);
      assert.equal(await page.locator('.plan-exam-item[open], .plan-exam-item .exam-preparation-link, .exam-interview-link').count(), 0, plan.name);
      assert.equal(await page.locator('.exam-preparation-links .exam-preparation-link[href="#/preparation?subject=computing"]').isVisible(), true, plan.name);
      assert.equal(await page.locator('.preparation-interview-detail').count(), plan.id === intelligence.id ? 1 : 0, plan.name);
    }
    await go('#/majors?id=' + mechanical.id, '#plan-exams');
    assert.equal(await page.locator('.exam-preparation-link[href="#/preparation?subject=computing"]').count(), 0);
    assert.equal(await page.locator('.exam-preparation-link[href="#/preparation?subject=math"]').count(), 0);
    assert.equal(await page.locator('.exam-interview-link').count(), 0);
    pass('All six computing-exam majors expose the computing entry without expanding exam details; no major links to a math resource page.');

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.evaluate(() => {
      localStorage.removeItem('zhuanxiang-v1');
      localStorage.removeItem('zhuanxiang-home-position-v1');
    });
    await go('#/flow', '#phase-2');
    async function expectFlowEntries(showComputing) {
      const expected = showComputing ? ['#/preparation?subject=computing'] : [];
      await page.waitForFunction(links => JSON.stringify([...document.querySelectorAll('.flow-preparation-links > a')].map(link => link.getAttribute('href'))) === JSON.stringify(links), expected);
      assert.deepEqual(await page.locator('.flow-preparation-links > a').evaluateAll(links => links.map(link => link.getAttribute('href'))), expected);
      assert.equal(await page.locator('.flow-preparation-links > details.flow-math-preparation#flow-math-preparation').count(), 1);
      assert.equal(await page.locator('#flow-math-preparation > summary.btn.small.flow-entry-link').count(), 1);
      assert.equal(await page.locator('.flow-preparation-links a[href="#/preparation?subject=math"]').count(), 0);
      if (showComputing) {
        const positions = await page.locator('#flow-math-preparation > summary, .flow-preparation-links > a').evaluateAll(links => links.map(link => { const box = link.getBoundingClientRect(); return { x: box.x, y: box.y }; }));
        assert(positions[0].x < positions[1].x, 'Math must be to the left of computing.');
        assert(Math.abs(positions[0].y - positions[1].y) < 2, 'Both resource entries must share a row.');
      }
      assert.equal(await page.locator('#phase-2 a[href="#/preparation?subject=interview"]').count(), 0);
      assert.equal(await page.locator('#phase-2 .preparation-introduction').count(), 1);
    }
    async function routeTo(route, marker) {
      await page.evaluate(hash => { location.hash = hash; }, route);
      await page.locator(marker).first().waitFor();
      await page.locator('#main .loading').waitFor({ state: 'detached' });
    }
    async function expectMathOpen(open) {
      await page.waitForFunction(expected => document.querySelector('#flow-math-preparation')?.open === expected, open);
      assert.equal(await page.locator('#flow-math-preparation .preparation-math-guide').isVisible(), open);
      assert.equal(new URL(page.url()).hash, '#/flow', 'Math toggles in place without changing the route.');
    }
    async function waitForMathPersistence(open) {
      await page.waitForFunction(expected => {
        try {
          const position = JSON.parse(localStorage.getItem('zhuanxiang-home-position-v1'));
          return position?.details?.find(item => item.id === 'flow-math-preparation')?.open === expected;
        } catch { return false; }
      }, open);
    }
    async function waitForFlowRestore() {
      await page.locator('.flow-preparation-links').waitFor();
      await page.waitForFunction(() => !document.querySelector('#main')?.classList.contains('home-position-restoring'));
    }
    async function setProfile(plan, target = true) {
      await page.locator(target ? '#target-major-open' : '#my-major-open').click();
      await page.locator(target ? '#target-profile-college' : '#profile-college').selectOption('');
      await page.locator(target ? '#target-profile-plan' : '#profile-plan').selectOption(plan.id);
      await page.locator(target ? '#target-major-form button[type="submit"]' : '#my-major-form button[type="submit"]').click();
      await page.locator(target ? '#target-major-dialog' : '#my-major-dialog').waitFor({ state: 'hidden' });
    }
    async function clearTarget() {
      await page.locator('#target-major-open').click();
      await page.locator('#target-major-clear').click();
      await page.locator('#target-major-dialog').waitFor({ state: 'hidden' });
    }
    async function toggleFavorite(plan, selected) {
      await routeTo('#/majors?id=' + plan.id, '#plan-exams');
      await page.locator(`[data-favorite="${plan.id}"]`).click();
      assert.equal(await page.locator(`[data-favorite="${plan.id}"]`).getAttribute('aria-pressed'), String(selected));
      await page.locator('nav a[data-nav="flow"]').click();
      await page.locator('.flow-preparation-links').waitFor();
    }
    await expectFlowEntries(false);
    await expectMathOpen(false);
    await page.locator('#flow-math-preparation > summary').click();
    await expectMathOpen(true);
    assert.match(await page.locator('#flow-math-preparation .preparation-math-guide').textContent(), /高数 A.*期末考试/);
    assert.match(await page.locator('#flow-math-preparation .preparation-math-guide').textContent(), /打印店.*往年期末试卷/);
    await waitForMathPersistence(true);
    await page.locator('#flow-math-preparation > summary').click();
    await expectMathOpen(false);
    await waitForMathPersistence(false);
    await page.locator('#flow-math-preparation > summary').focus();
    await page.keyboard.press('Enter');
    await expectMathOpen(true);
    await waitForMathPersistence(true);
    await routeTo('#/majors', '#major-results');
    await page.locator('nav a[data-nav="flow"]').click();
    await waitForFlowRestore();
    await expectMathOpen(true);
    await page.reload();
    await waitForFlowRestore();
    await expectMathOpen(true);
    await page.locator('#flow-math-preparation > summary').focus();
    await page.keyboard.press('Space');
    await expectMathOpen(false);
    await waitForMathPersistence(false);
    await page.reload();
    await waitForFlowRestore();
    await expectMathOpen(false);
    pass('The native math disclosure opens and closes in place with mouse, Enter and Space; its content is visible only when open and its state survives returning to flow and refreshing.');

    await setProfile(cs, false);
    await expectFlowEntries(false);
    await setProfile(cs);
    await expectFlowEntries(true);
    await setProfile(mechanical);
    await expectFlowEntries(false);
    await setProfile(communication);
    await expectFlowEntries(true);
    await clearTarget();
    await expectFlowEntries(false);
    pass('Setting only my original major never reveals computing; setting/changing/clearing the target updates flow immediately, including communication engineering.');

    await toggleFavorite(mechanical, true);
    await expectFlowEntries(false);
    await toggleFavorite(cs, true);
    await expectFlowEntries(true);
    await toggleFavorite(communication, true);
    await expectFlowEntries(true);
    await toggleFavorite(cs, false);
    await expectFlowEntries(true);
    await setProfile(cs);
    await toggleFavorite(communication, false);
    await expectFlowEntries(true);
    await clearTarget();
    await expectFlowEntries(false);
    await toggleFavorite(communication, true);
    await expectFlowEntries(true);
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: width < 500 ? 844 : 1000 });
      if (await page.locator('#flow-math-preparation').evaluate(element => element.open)) await page.locator('#flow-math-preparation > summary').click();
      await expectMathOpen(false);
      await expectFlowEntries(true);
      await page.locator('.flow-preparation-links').scrollIntoViewIfNeeded();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Flow resource entries overflow at ' + width);
      await page.locator('.flow-preparation-links').locator('..').screenshot({ path: path.join(output, `flow-written-exam-${width}.png`) });
      await page.locator('#flow-math-preparation > summary').click();
      await expectMathOpen(true);
      await expectFlowEntries(true);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Expanded math guide overflows at ' + width);
      const mathLayout = await page.locator('.flow-preparation-links').evaluate(element => ({
        rowWidth: element.getBoundingClientRect().width,
        contentWidth: element.querySelector('.flow-math-body').getBoundingClientRect().width,
      }));
      assert(Math.abs(mathLayout.rowWidth - mathLayout.contentWidth) <= 2, `Expanded math must span the full entry row at ${width}px: ${JSON.stringify(mathLayout)}`);
      await page.locator('.flow-preparation-links').locator('..').screenshot({ path: path.join(output, `flow-written-exam-expanded-${width}.png`) });
    }
    await waitForMathPersistence(true);
    pass('At 320, 390 and 1440px, the math disclosure stays left of computing before and after expansion with no horizontal overflow.');
    await page.locator('.flow-preparation-links > a[href="#/preparation?subject=computing"]').click();
    await page.locator('.preparation-file').first().waitFor();
    await routeTo('#/flow', '.flow-preparation-links');
    await waitForFlowRestore();
    await expectMathOpen(true);
    await expectFlowEntries(true);
    pass('Real favorite add/remove actions preserve the computing visibility rule; computing still opens its resource page while the math disclosure remains expanded on return.');

    await page.locator('#announcement-open').click();
    await page.locator('.welcome-scroll a[href="#/preparation"]').click();
    await page.locator('.preparation-file').first().waitFor();
    assert.equal(await page.locator('#welcome-dialog').evaluate(element => element.open), false);
    pass('The announcement opens the computing resource page and closes its dialog.');

    await go('#/preparation?subject=computing', '.preparation-file');
    const document = manifest.files.find(file => file.format === 'docx');
    const downloadPromise = page.waitForEvent('download');
    await page.locator(`[data-resource="${document.id}"] a[download]`).click();
    const download = await downloadPromise;
    assert.equal(download.suggestedFilename(), document.fileName);
    assert.equal(digest(await fs.readFile(await download.path())), document.sha256);
    pass('Word download keeps the original filename and complete file contents.');

    assert.deepEqual(results.errors, []);
    assert.deepEqual(results.failedResources, []);
    pass('No browser exceptions or failed resources.');
  } finally {
    await fs.writeFile(path.join(output, 'results.json'), JSON.stringify(results, null, 2));
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
let playwright;
try { playwright = require('playwright'); } catch { playwright = require(path.join(process.env.USERPROFILE, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const base = new URL(process.argv[2] || 'http://127.0.0.1:5173/').href;
const out = path.resolve(__dirname, '../../tmp/downgrade-reference-check');

(async () => {
  await fs.mkdir(out, { recursive: true });
  const dataResponse = await fetch(new URL('data/downgrade-reference.json', base));
  assert.equal(dataResponse.status, 200, 'Public reference dataset loads');
  const data = await dataResponse.json();
  assert.equal(data.rows.length, 655);
  assert.equal(data.rows.filter(row => row.firstYearComparable).length, 564);
  assert.equal(data.rows.filter(row => row.firstYearComparable && row.year >= 2025).length, 299);
  const identities = new Set();
  for (const row of data.rows) {
    for (const forbidden of ['name', 'studentId', 'studentName', 'serial', 'originalStudentId']) assert.equal(Object.hasOwn(row, forbidden), false, `No personal field ${forbidden}`);
    const key = JSON.stringify([row.year, row.originalMajor, row.targetMajor]);
    assert(!identities.has(key), `Duplicate annual transfer direction ${key}`);
    identities.add(key);
    assert(Number.isFinite(row.gap) && row.gap >= 19, key);
  }

  const browser = await playwright.chromium.launch({ headless: true, executablePath: path.join(process.env.USERPROFILE, 'AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe') });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  await context.addInitScript(() => { try { localStorage.setItem('zhuanxiang-welcome-v1', '1'); localStorage.setItem('zhuanxiang-glass-theme', 'light'); } catch {} });
  const page = await context.newPage();
  const errors = [], failedResources = [], checks = [], dimensions = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400 && !response.url().includes('/api/')) failedResources.push({ status: response.status(), url: response.url() }); });
  const pass = text => { checks.push(text); console.log('PASS ' + text); };
  const recentRows = () => data.rows.filter(row => row.firstYearComparable && row.year >= 2025);
  const settle = async () => {
    await page.locator('#downgrade-source').waitFor();
    await page.locator('#main .loading').waitFor({ state: 'detached' });
  };
  async function waitCount(count) {
    await page.waitForFunction(count => {
      const caption = document.querySelector('#downgrade-caption')?.textContent || '';
      return new RegExp('(^|\\D)' + count + '(?!\\d)').test(caption.replaceAll(',', ''));
    }, count);
  }
  async function reset() { await page.locator('#downgrade-reset').click(); await waitCount(299); }
  async function readRows() {
    return page.locator('#downgrade-rows > tr').evaluateAll(rows => rows.map(row => [...row.cells].map(cell => cell.textContent.trim())));
  }
  async function assertRows(expected, label) {
    await waitCount(expected.length);
    if (!expected.length) { assert.equal(await page.locator('#downgrade-results .empty').count(), 1, label); assert(await page.locator('#downgrade-pagination').isHidden(), 'Empty results hide pagination'); return; }
    const actual = await readRows();
    assert.equal(actual.length, Math.min(25, expected.length), label + ' page size');
    for (const cells of actual) {
      assert.equal(cells.length, 4, label + ' four columns');
      const match = expected.find(row => cells[0].includes(String(row.year)) && cells[1].includes(row.originalMajor) && cells[2].includes(row.targetMajor) && Number.parseFloat(cells[3]) === row.gap);
      assert(match, label + ': ' + cells.join(' | '));
    }
  }

  try {
    await page.goto(base + '#/flow');
    await page.locator('.flow-route').waitFor();
    assert(await page.locator('.flow-route a[href="#/downgrade-reference"]').count() >= 1, 'Flow exposes new reference page');
    await page.locator('.flow-route a[href="#/downgrade-reference"]').first().click();
    await settle();
    assert.equal((await page.locator('#main h1').textContent()).trim(), '往年降级参考');
    assert.match(await page.title(), /往年降级参考/);
    const text = await page.locator('#main').innerText();
    for (const term of ['2018', '2024', '26', '仅供参考']) assert(text.includes(term), `Intro discloses ${term}`);
    assert.match(text, /注意事项|查看前请注意/);
    assert(!/(现行|统一)[^。\n]{0,20}26[^。\n]{0,20}(强制|必须)/.test(text), 'Does not present 26 as current universal compulsory threshold');
    assert(!text.includes('姓名') && !text.includes('学号'), 'Public page excludes personal fields');
    const headers = await page.locator('.downgrade-table th').allTextContents();
    assert.equal(headers.length, 4);
    assert.match(headers[0], /年份/); assert.match(headers[1], /原专业|转出专业/); assert.match(headers[2], /转入专业/); assert.match(headers[3], /学分差/);
    assert.equal(await page.locator('#downgrade-year').inputValue(), 'recent');
    assert.equal(await page.locator('#downgrade-first-year').isChecked(), true);
    await assertRows(recentRows(), 'Recent comparable default');
    pass('Flow entry, page title, policy context, four columns and public data privacy');

    const firstPage = await readRows();
    const firstPageText = await page.locator('#downgrade-rows').innerText();
    assert.equal(await page.locator('#downgrade-prev').isDisabled(), true);
    await page.locator('#downgrade-next').click();
    await page.waitForFunction(first => document.querySelector('#downgrade-rows')?.innerText !== first, firstPageText);
    assert.notDeepEqual(await readRows(), firstPage);
    assert.equal((await readRows()).length, 25);
    assert.equal(await page.locator('#downgrade-prev').isEnabled(), true);
    assert.match(await page.locator('#downgrade-page-status').textContent(), /2/);
    await page.locator('#downgrade-prev').click();
    assert.deepEqual(await readRows(), firstPage);
    pass('25-row pagination, previous/next state and returning to the first page');

    await page.locator('#downgrade-year').selectOption('all');
    await assertRows(data.rows.filter(row => row.firstYearComparable), 'All-year comparable');
    await page.locator('#downgrade-first-year').uncheck();
    await assertRows(data.rows, 'All years and all grade cohorts');
    for (const year of [2023, 2024, 2025, 2026]) {
      await page.locator('#downgrade-year').selectOption(String(year));
      await assertRows(data.rows.filter(row => row.year === year), `Year ${year}`);
    }
    await reset();
    pass('299 recent / 564 comparable / 655 total and individual-year filters');

    const boundary = data.rows.find(row => row.gap === 19);
    assert(boundary, 'Cases at exactly 19 credits are retained');
    const boundaryQuery = new URLSearchParams({source:boundary.originalMajor,target:boundary.targetMajor,year:String(boundary.year),cohort:'all'});
    await page.goto(base + '#/downgrade-reference?' + boundaryQuery);
    await settle();
    await assertRows([boundary], 'Exactly 19 credits remains a numeric case');
    await page.goto(base + '#/downgrade-reference?' + new URLSearchParams({source:'通信工程',target:'计算机科学与技术',year:'2026',cohort:'all'}));
    await settle();
    await assertRows([], 'Deleted 15-credit case does not reappear through a direct URL');
    const supplied = data.rows.find(row => row.provenance === 'supplied' && row.originalPlanId === null);
    assert(supplied, 'User-supplied gap is present without a source plan');
    const suppliedQuery = new URLSearchParams({source:supplied.originalMajor,target:supplied.targetMajor,year:String(supplied.year),cohort:'all'});
    await page.goto(base + '#/downgrade-reference?' + suppliedQuery);
    await settle();
    await assertRows([supplied], 'User-supplied gap is retained');
    assert.equal(await page.locator('#downgrade-rows tr td:nth-child(3) a').count(), 0, 'A missing source plan does not produce a broken comparison link');
    await reset();
    pass('Below-19 cases are absent, exactly 19 remains and supplied cases have no broken plan links');

    await page.locator('#downgrade-source').fill('通信');
    await assertRows(recentRows().filter(row => row.originalMajor.includes('通信')), 'Original-major search');
    await page.locator('#downgrade-target').fill('计算机');
    await assertRows(recentRows().filter(row => row.originalMajor.includes('通信') && row.targetMajor.includes('计算机')), 'Independent source/target intersection');
    await page.locator('#downgrade-year').selectOption('2026');
    const sample = data.rows.find(row => row.year === 2026 && row.originalMajor === '数据计算及应用' && row.targetMajor === '信息安全');
    assert(sample && sample.gap === 19.5 && sample.firstYearComparable, 'Known source/target case is 19.5 credits');
    await page.locator('#downgrade-source').fill(sample.originalMajor);
    await page.locator('#downgrade-target').fill(sample.targetMajor);
    await assertRows([sample], 'Known 2026 direction');
    const targetCollege = sample.targetCollege;
    await page.locator('#downgrade-college').selectOption(targetCollege);
    await assertRows([sample], 'Target-college intersection');
    const filteredHash = new URL(page.url()).hash;
    assert(filteredHash.includes('?'), 'Filter state is reflected in the URL');
    await page.reload(); await settle();
    assert.equal(await page.locator('#downgrade-source').inputValue(), sample.originalMajor);
    assert.equal(await page.locator('#downgrade-target').inputValue(), sample.targetMajor);
    assert.equal(await page.locator('#downgrade-year').inputValue(), '2026');
    assert.equal(await page.locator('#downgrade-college').inputValue(), targetCollege);
    await assertRows([sample], 'Refresh retains filter results');
    for (const theme of ['dark', 'light']) {
      await page.locator(`[data-theme-choice="${theme}"]`).click();
      assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
      assert.equal(await page.locator('#downgrade-source').inputValue(), sample.originalMajor);
      assert.equal(await page.locator('#downgrade-target').inputValue(), sample.targetMajor);
      assert.equal(new URL(page.url()).hash, filteredHash);
      await assertRows([sample], `${theme} retains filters`);
    }
    await reset();
    await page.locator('#downgrade-source').fill('计算机');
    await page.locator('#downgrade-target').fill('通信');
    await assertRows(recentRows().filter(row => row.originalMajor.includes('计算机') && row.targetMajor.includes('通信')), 'Reverse direction has its own result set');
    await page.locator('#downgrade-source').fill('不存在的专业<&>');
    await assertRows([], 'No matching direction');
    assert.equal(await page.locator('#downgrade-results script').count(), 0);
    await reset();
    assert.equal(await page.locator('#downgrade-source').inputValue(), '');
    assert.equal(await page.locator('#downgrade-target').inputValue(), '');
    assert.equal(await page.locator('#downgrade-college').inputValue(), '');
    assert.equal(await page.locator('#downgrade-year').inputValue(), 'recent');
    assert.equal(await page.locator('#downgrade-first-year').isChecked(), true);
    pass('Directional search, combined filters, no results, reset, URL refresh and theme persistence');

    await page.goto(base + `#/compare?source=${encodeURIComponent(sample.originalPlanId)}&target=${encodeURIComponent(sample.targetPlanId)}&scope=2`);
    await page.locator('a.downgrade-compare-entry').waitFor();
    const entry = await page.locator('a.downgrade-compare-entry').getAttribute('href');
    assert(entry.startsWith('#/downgrade-reference?'), entry);
    const params = new URLSearchParams(entry.split('?')[1]);
    assert.equal(params.get('source'), sample.originalMajor);
    assert.equal(params.get('target'), sample.targetMajor);
    await page.locator('a.downgrade-compare-entry').click(); await settle();
    assert.equal(await page.locator('#downgrade-source').inputValue(), sample.originalMajor);
    assert.equal(await page.locator('#downgrade-target').inputValue(), sample.targetMajor);
    await assertRows(recentRows().filter(row => row.originalMajor.includes(sample.originalMajor) && row.targetMajor.includes(sample.targetMajor)), 'Comparison entry preserves direction');
    pass('Comparison entry passes original and target professional names in the correct direction');

    const recalculated = data.rows.find(row => row.year === 2026 && row.originalMajor === '数据计算及应用' && row.targetMajor === '信息安全');
    assert.equal(recalculated.gap, 19.5, 'Higher-tier replacements reduce the old 33.5-credit gap to 19.5');
    await page.goto(base + '#/downgrade-reference?' + new URLSearchParams({ source: recalculated.originalMajor, target: recalculated.targetMajor, year: '2026', cohort: 'all' }));
    await settle();
    await assertRows([recalculated], 'Recalculated reference direction');
    await page.locator('#downgrade-rows tr td:nth-child(3) a').click();
    await page.locator('#export-report').waitFor();
    const downloadEvent = page.waitForEvent('download');
    await page.locator('#export-report').click();
    const download = await downloadEvent;
    const report = JSON.parse(await fs.readFile(await download.path(), 'utf8'));
    assert.equal(report.missingRequiredCredits, recalculated.gap, 'Reference gap equals the comparison page export');
    assert.equal(report.replaceableRequiredCredits, 14);
    assert.equal(report.replacementPolicy.higherLevelOverridesCredits, true);
    await page.locator('a.downgrade-compare-entry').click(); await settle();
    pass('Updated 19.5-credit reference matches the live comparison and deducts 14 replaceable credits');

    await reset();
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: width === 1440 ? 1000 : 844 });
      for (const theme of ['light', 'dark']) {
        await page.locator(`[data-theme-choice="${theme}"]`).click();
        const layout = await page.evaluate(() => {
          const table = document.querySelector('.downgrade-table');
          return { width: innerWidth, pageWidth: document.documentElement.scrollWidth, tableWidth: table.clientWidth, tableContentWidth: table.scrollWidth, overflow: getComputedStyle(table).overflowX };
        });
        dimensions.push({ theme, ...layout });
        assert(layout.pageWidth <= layout.width + 1, JSON.stringify({ theme, ...layout }));
        if (width < 650) {
          assert(layout.tableContentWidth > layout.tableWidth, 'Narrow table uses its own horizontal scroll area');
          assert.match(layout.overflow, /auto|scroll/);
          await page.locator('.downgrade-table').evaluate(element => { element.scrollLeft = element.scrollWidth; });
          assert(await page.locator('.downgrade-table').evaluate(element => element.scrollLeft > 0));
          await page.locator('.downgrade-table').evaluate(element => { element.scrollLeft = 0; });
        }
        const unnamed = await page.locator('#main input, #main select, #main button').evaluateAll(elements => elements.filter(element => element.checkVisibility() && !(element.getAttribute('aria-label') || element.getAttribute('aria-labelledby') || element.innerText || element.title || [...(element.labels || [])].map(label => label.textContent).join('')).trim()).map(element => element.outerHTML));
        assert.deepEqual(unnamed, [], 'Search and pagination controls have accessible names');
        await page.screenshot({ path: path.join(out, `reference-${width}-${theme}.png`), fullPage: true });
      }
    }
    pass('1440/390/320px in both themes: no page overflow, usable table scroll and named controls');
    assert.deepEqual(errors, []);
    assert.deepEqual(failedResources, []);
    pass('No browser exceptions or failed static resources');
    await fs.writeFile(path.join(out, 'results.json'), JSON.stringify({ checks, errors, failedResources, dimensions }, null, 2));
  } catch (error) {
    await page.screenshot({ path: path.join(out, 'failure.png'), fullPage: true }).catch(() => {});
    throw error;
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

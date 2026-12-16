const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const { chromium } = require(path.join(process.env.USERPROFILE, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const base = process.argv[2] || 'http://127.0.0.1:5180/';

(async () => {
  const catalog = await (await fetch(base + 'data/catalog.json')).json();
  const find = name => catalog.plans.find(p => p.name === name);
  const clinical = find('临床医学'), wu = catalog.plans.find(p => p.name.includes('吴仲华班'));
  const browser = await chromium.launch({headless:true, executablePath:path.join(process.env.USERPROFILE, 'AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe')});
  const out = path.join(__dirname, '../test-results');
  await fs.mkdir(out, {recursive:true});
  const page = await browser.newPage({viewport:{width:1440,height:1000}, acceptDownloads:true, reducedMotion:'reduce'});
  const errors = [], checks = [];
  page.on('pageerror', e => errors.push(e.message));
  const pass = name => {checks.push(name);console.log('PASS ' + name);};
  async function go(hash) {await page.goto(base+hash);await page.locator('.loading').waitFor({state:'detached'});}
  try {
    await go('#/majors?id='+clinical.id);
    assert.doesNotMatch(await page.locator('body').textContent(), /数据核对说明|具体类别和影响/);
    assert.equal(await page.locator('#main .notice').count(),0);
    await page.locator('#plan-source-notes').evaluate(n=>n.open=true);
    assert.equal(await page.locator('#plan-source-notes').getAttribute('open'), '');
    assert.equal(await page.locator('#plan-source-notes [data-review-kind=resolved]').count(),3);
    assert.match(await page.locator('#plan-source-notes').textContent(), /33.5.*60/);
    assert(await page.locator('#plan-source-notes a[href$="#page=8"]').count());
    await page.locator('.credit-breakdown>summary').click();assert.match(await page.locator('.credit-breakdown').textContent(), /188/);assert.match(await page.locator('.credit-breakdown').textContent(), /210/);
    await page.locator('.credit-breakdown').screenshot({path:path.join(out,'credit-summary-clinical.png')});
    pass('clinical displays calculated category totals and sources');

    await go('#/majors?id='+wu.id);
    await page.locator('#plan-source-notes').evaluate(n=>n.open=true);
    const duplicate = page.locator('#plan-source-notes article').filter({hasText:'课程代码重复'});
    assert.match(await duplicate.textContent(), /已核实原文情况/);
    assert.doesNotMatch(await duplicate.textContent(), /待核对/);
    assert.equal(await page.locator('#plan-source-notes [data-review-kind=source]').count(),2);
    pass('Wu source facts are distinct from unresolved differences');

    const micro = find('微电子科学与工程');
    await go('#/majors?id='+micro.id);
    assert.equal(await page.locator('#main .notice').count(),0);
    assert.equal(await page.locator('#show-source-notes').count(),0);
    assert.equal(await page.locator('#plan-source-notes').count(),0);
    const microData=await(await fetch(base+`data/plans/${micro.id}.json`)).json();
    const missingCode=microData.courses.find(c=>c.kind==='课程'&&!c.code);
    await page.locator('#plan-search').fill(missingCode.name);
    assert.equal(await page.locator('#plan-courses tbody tr td').first().locator('small').textContent(),'');
    assert.doesNotMatch(await page.locator('body').textContent(),/课程代码缺失/);
    await go(`#/compare?source=${micro.id}&target=${micro.id}&scope=all`);
    assert.equal(await page.locator('.comparison-issues').count(),0);
    const microExport=page.waitForEvent('download');await page.locator('#export-report').click();
    const microFile=await microExport;const microReport=JSON.parse(await fs.readFile(await microFile.path(),'utf8'));
    assert.deepEqual(microReport.issues,[]);assert.deepEqual(microReport.sourceNotes,[]);
    pass('missing-code warnings are absent from course pages, comparisons and exported reports');

    await go(`#/compare?source=${clinical.id}&target=${clinical.id}&scope=all`);
    await page.locator('.comparison-issues>summary').click();
    assert.equal(await page.locator('.comparison-issues article').count(),3);
    const downloadEvent = page.waitForEvent('download');
    await page.locator('#export-report').click();
    const download = await downloadEvent;
    const report = JSON.parse(await fs.readFile(await download.path(),'utf8'));
    assert.equal(report.issues.length,3);
    assert.equal(report.sourceNotes.length,3);assert.equal(report.targetCredits.total,210);assert.equal(report.targetCredits.required,188);assert.equal(report.targetCredits.elective,22);
    assert(report.sourceNotes.every(n=>n.resolution==='course-details' && n.impact && n.pages.length>0));
    const popupEvent = page.waitForEvent('popup');
    await page.locator('#print-report').click();
    const popup = await popupEvent;
    await popup.locator('h1').waitFor();
    assert.match(await popup.locator('body').textContent(), /已按课程明细核算/);
    assert.doesNotMatch(await popup.locator('body').textContent(), /数据核对说明/);
    assert.equal(await popup.locator('[data-review-kind=resolved]').count(),3);
    await popup.close();
    pass('comparison, JSON and print use the same reviewed notes without duplicate counting');

    const logistics = find('物流管理');
    await go(`#/compare?source=${logistics.id}&target=${logistics.id}&scope=all`);
    await page.locator('.comparison-issues>summary').click();
    assert.equal(await page.locator('.comparison-issues [data-review-kind=calculation]').count(),0);
    await page.getByText('目标专业选修模块要求',{exact:false}).click();
    assert.equal(await page.locator('[data-group=X01]').count(),0);
    await page.locator('[data-group=G07]>summary').click();
    assert.match(await page.locator('[data-group=G07] .group-progress').textContent(),/11 \/ 11/);
    pass('logistics professional electives form a single eleven-credit pool');

    await go('#/majors');
    assert.doesNotMatch(await page.locator('#major-results').textContent(), /数据核对说明/);
    assert.match(await page.locator(`.major-card:has(a[href="#/majors?id=${clinical.id}"])`).textContent(), /2024版/);
    assert.doesNotMatch(await page.locator(`.major-card:has(a[href="#/majors?id=${clinical.id}"])`).textContent(), /差异|待确认/);
    pass('resolved allocation differences no longer flag major cards');

    await go('#/majors?id='+clinical.id);
    for (const width of [1440,768,390,320]) {
      await page.setViewportSize({width,height:1000});
      for (const theme of ['light','dark']) {
        await page.locator(`[data-theme-choice=${theme}]`).click();
        await page.locator('#plan-source-notes').evaluate(n=>n.open=true);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`${width} ${theme}`);
        if ((width===1440&&theme==='light')||(width===390&&theme==='dark')) await page.screenshot({path:path.join(out,`issue-review-${width}-${theme}.png`)});
      }
    }
    pass('source sections fit desktop, tablet and phone in both themes');
    await page.setViewportSize({width:1440,height:1000});
    const transport=find('交通运输'),product=find('产品设计'),information=find('信息管理与信息系统');
    const transportData=await(await fetch(base+`data/plans/${transport.id}.json`)).json();
    await go('#/majors?id='+transport.id);
    await page.locator('[data-group=X01]>summary').click();
    assert.match(await page.locator('[data-group=X01]').textContent(),/两组二选一/);
    assert.equal(await page.locator('[data-group=X01] [data-group=G06]').count(),1);
    assert.equal(await page.locator('[data-group=X01] [data-group=G07]').count(),1);
    const a=transportData.groups.find(g=>g['组编号']==='G06'),b=transportData.groups.find(g=>g['组编号']==='G07');
    const ids=[...a.memberIds.slice(0,3),...b.memberIds.slice(0,2)];
    await page.evaluate(({pid,ids})=>localStorage.setItem('zhuanxiang-v1',JSON.stringify({passed:{[pid]:ids}})),{pid:transport.id,ids});
    await page.reload();await page.locator('.loading').waitFor({state:'detached'});
    await go(`#/compare?source=${transport.id}&target=${transport.id}&mode=personal&scope=all`);
    await page.getByText('目标专业选修模块要求',{exact:false}).click();
    await page.locator('[data-group=X01]>summary').click();
    assert.match(await page.locator('.elective-choice>div>.group-progress').textContent(),/6 \/ 10.*尚差 4/);
    const transportDownload=page.waitForEvent('download');await page.locator('#export-report').click();
    const transportFile=await transportDownload;
    const transportReport=JSON.parse(await fs.readFile(await transportFile.path(),'utf8'));
    const choice=transportReport.electives.find(g=>g.id==='X01');
    assert.equal(choice.selection,'one-of');assert.equal(choice.satisfied,6);assert.equal(choice.remaining,4);assert.equal(choice.alternatives.length,2);
    const transportPopupEvent=page.waitForEvent('popup');await page.locator('#print-report').click();
    const transportPopup=await transportPopupEvent;await transportPopup.locator('h1').waitFor();
    assert.match(await transportPopup.locator('body').textContent(),/两组二选一/);await transportPopup.close();
    pass('transportation choice and mixed-branch shortfall agree in page, JSON and print');

    await go('#/majors?id='+product.id);
    await page.locator('[data-group=G07]>summary').click();await page.locator('[data-group=G09]>summary').click();
    assert.equal(await page.locator('[data-group=G07] .group-members li').count(),9);
    assert.equal(await page.locator('[data-group=G09] .group-members li').count(),2);
    assert.match(await page.locator('[data-group=G07]>summary').textContent(),/11/);
    assert.match(await page.locator('[data-group=G09]').textContent(),/无最低学分要求/);
    assert.doesNotMatch(await page.locator('[data-group=G09]').textContent(),/未注明|待确认/);
    pass('product design keeps the nine-course eleven-credit pool separate from two optional courses');

    await go('#/majors?id='+information.id);
    await page.locator('#plan-search').fill('区块链技术及应用');
    assert.equal(await page.locator('#plan-courses tbody tr').count(),1);
    assert.equal(await page.locator('#plan-courses tbody tr td').first().locator('small').textContent(),'');
    assert.doesNotMatch(await page.locator('body').textContent(),/选修组要求未标注|课程代码缺失/);
    await page.locator('[data-group=G06]>summary').click();
    assert.match(await page.locator('[data-group=G06]').textContent(),/无单独最低学分要求/);
    await go('#/majors?view=courses');await page.locator('#course-query').fill('区块链技术及应用');await page.locator('#global-search button').click();
    const infoRow=page.locator('#course-results tbody tr').filter({hasText:'信息管理与信息系统'});
    await infoRow.waitFor();assert.equal(await infoRow.locator('td').first().locator('small').textContent(),'');
    pass('information systems blanks missing codes in both course views and suppresses ignored warnings');

    for(const width of [320,390,768,1440]){
      await page.setViewportSize({width,height:1000});
      for(const theme of ['light','dark']){
        await page.locator(`[data-theme-choice=${theme}]`).click();
        await go('#/majors?id='+transport.id);await page.locator('[data-group=X01]').evaluate(node=>{node.open=true;});
        await page.locator('[data-group=G06]').evaluate(node=>{node.open=true;});
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`${width} ${theme} choice`);
        if(width===390&&theme==='dark'){await page.locator('[data-group=X01]').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'transport-choice-390-dark.png')});}
      }
    }
    pass('nested elective choice fits all four viewport sizes in both themes');
    assert.deepEqual(errors,[]);
    await fs.writeFile(path.join(out,'issue-review-results.json'),JSON.stringify({checks,errors},null,2));
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

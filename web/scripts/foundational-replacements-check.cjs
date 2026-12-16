const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {chromium}=require(path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const base=process.argv[2]||'http://127.0.0.1:5180/';
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:path.join(process.env.USERPROFILE,'AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe')});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:1100},acceptDownloads:true});
    await page.addInitScript(()=>localStorage.setItem('zhuanxiang-welcome-v1','1'));
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const catalog=await(await fetch(base+'data/catalog.json')).json();
    const plan=name=>catalog.plans.find(p=>p.name===name&&p.track==='普通培养');
    async function go(source,target,scope='2',personal=false){
      await page.goto(base+'#/compare?'+new URLSearchParams({source:plan(source).id,target:plan(target).id,scope,...(personal?{mode:'personal'}:{})}));
      await page.locator('#diff-table tbody').waitFor();
    }
    async function report(){
      const download=page.waitForEvent('download');await page.locator('#export-report').click();
      return JSON.parse(await fs.readFile(await(await download).path(),'utf8'));
    }
    await go('交通工程','制药工程');
    await page.locator('[data-status=replaceable]').click();
    assert.equal(await page.locator('#diff-table tbody tr').count(),3);
    assert.equal(await page.locator('#diff-table .status.replaceable').count(),3);
    const first=await report();
    assert.equal(first.replaceableRequiredCredits,10);
    assert.equal(first.missingRequiredCredits,first.rows.filter(r=>r.course.nature==='必修'&&!['matched','replaceable'].includes(r.status)).reduce((sum,r)=>sum+r.course.credits,0));
    assert.deepEqual(first.rows.filter(r=>r.status==='replaceable').map(r=>r.course.name).sort(),['高等数学C(I)','高等数学C(II)','大学物理C(I)'].sort());
    assert.equal(first.replacementPolicy.higherLevelOverridesCredits,true);
    await page.locator('#comparison-result').scrollIntoViewIfNeeded();
    await page.screenshot({path:path.join(__dirname,'../test-results/math-physics-replacements-desktop.png')});
    const popupEvent=page.context().waitForEvent('page');await page.locator('#print-report').click();
    const popup=await popupEvent;await popup.waitForLoadState();
    assert.match(await popup.locator('body').innerText(),/可替换/);
    assert.match(await popup.locator('body').innerText(),/已从待修学分扣除/);
    assert(!(await popup.locator('body').innerText()).includes('undefined'));
    await popup.close();
    await go('数学与应用数学','交通工程');
    const analysis=await report();
    const second=analysis.rows.find(r=>r.course.name==='高等数学A(II)');
    assert.equal(second.status,'replaceable');assert.equal(second.source.credits,5);assert.equal(second.course.credits,6);
    await go('交通工程','数学与应用数学');
    const reverse=await report();
    assert(reverse.rows.filter(r=>/^数学分析/.test(r.course.name)).every(r=>r.status!=='replaceable'));
    await go('储能科学与工程','临床医学','4');
    const combined=await report();
    const physics=combined.rows.find(r=>r.course.name==='大学物理D');
    assert.equal(physics.status,'replaceable');assert.equal(physics.sources.length,2);
    assert.equal(await page.locator('#diff-table tbody tr').filter({has:page.getByText('大学物理D',{exact:true})}).locator('.comparison-source-course').count(),2);
    assert(combined.rows.filter(r=>/^大学物理实验/.test(r.course.name)).every(r=>r.status!=='replaceable'));
    await go('交通工程','制药工程','2',true);
    await page.locator('#clear-passed').click();
    const empty=await report();
    assert.equal(empty.replaceableRequiredCredits,0);
    const source=await(await fetch(base+'data/plans/'+plan('交通工程').id+'.json')).json();
    for(const course of source.courses.filter(c=>/^高等数学A\(/.test(c.name))){await page.locator(`[data-passed="${course.id}"]`).check();}
    const personal=await report();
    assert.equal(personal.replaceableRequiredCredits,7);
    assert.equal(personal.missingRequiredCredits,empty.missingRequiredCredits-7);
    await page.locator('[data-status=replaceable]').click();
    assert.equal(await page.locator('#diff-table tbody tr').count(),2);
    await page.setViewportSize({width:390,height:844});
    await page.locator('#comparison-result').scrollIntoViewIfNeeded();
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:path.join(__dirname,'../test-results/math-physics-replacements-mobile.png')});
    assert.deepEqual(errors,[]);
    console.log('PASS A→C and B→C physics, 10 target credits deducted, analysis II 5→A II 6, reverse blocked, full-physics combination, lab rules excluded, personal selection 0→7 credits, JSON/print agreement and mobile width');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

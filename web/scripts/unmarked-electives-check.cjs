const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require(path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const base=process.argv[2]||'http://127.0.0.1:5180/';
(async()=>{
  const catalog=await(await fetch(base+'data/catalog.json')).json();
  const browser=await chromium.launch({headless:true,executablePath:path.join(process.env.USERPROFILE,'AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe')});
  const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce',acceptDownloads:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const out=path.join(__dirname,'../test-results');await fs.mkdir(out,{recursive:true});
  async function go(hash){await page.goto(base+hash);await page.locator('.loading').waitFor({state:'detached'});}
  try{
    for(const [name,id,quotaId,quota] of [['工业设计','G07','G08',11],['新能源汽车工程','G05','G06',4],['机器人工程','G07','G08',4],['生物技术','G06','G07',10],['软件工程','G07','G05',11],['食品质量与安全','G07','G08',6]]){
      const plan=catalog.plans.find(p=>p.name===name);
      await go('#/majors?id='+plan.id);await page.locator(`[data-group=${id}]`).evaluate(n=>n.open=true);
      assert.match(await page.locator(`[data-group=${id}]`).textContent(),/无单独最低学分要求/);
      assert.doesNotMatch(await page.locator(`[data-group=${id}]`).textContent(),/未注明|待确认|最低要求未/);
      assert.match(await page.locator(`[data-group=${quotaId}]>summary`).textContent(),new RegExp(`至少 ${quota} 学分`));
      console.log('PASS '+name+' preserves the adjacent quota and makes the blank block optional');
    }
    const forming=catalog.plans.find(p=>p.name==='材料成型及控制工程');
    const data=await(await fetch(base+`data/plans/${forming.id}.json`)).json();
    const mixed=data.electiveChoices[0].groupIds.map(id=>data.groups.find(g=>g['组编号']===id).memberIds[0]);
    await page.evaluate(({id,mixed})=>localStorage.setItem('zhuanxiang-v1',JSON.stringify({passed:{[id]:mixed}})),{id:forming.id,mixed});
    await page.reload();await page.locator('.loading').waitFor({state:'detached'});
    await go(`#/compare?source=${forming.id}&target=${forming.id}&scope=all&mode=personal`);
    await page.getByText('目标专业选修模块要求',{exact:false}).click();
    await page.locator('[data-group=X01]').evaluate(n=>n.open=true);
    assert.match(await page.locator('[data-group=X01]>summary').textContent(),/三个方向选一/);
    assert.match(await page.locator('.elective-choice>div>.group-progress').textContent(),/3 \/ 11.*尚差 8/);
    for(const [id,name] of [['G06','铸造方向'],['G07','锻压方向'],['G07-W','焊接方向']])assert.match(await page.locator(`[data-group=${id}]>summary`).textContent(),new RegExp(name));
    const downloadEvent=page.waitForEvent('download');await page.locator('#export-report').click();
    const download=await downloadEvent;const report=JSON.parse(await fs.readFile(await download.path(),'utf8'));
    const choice=report.electives.find(g=>g.id==='X01');assert.equal(choice.alternatives.length,3);assert.equal(choice.selectionLabel,'三个方向选一');
    assert.deepEqual(choice.alternatives.map(g=>g.module),['铸造方向','锻压方向','焊接方向']);
    const popupEvent=page.waitForEvent('popup');await page.locator('#print-report').click();const popup=await popupEvent;await popup.locator('h1').waitFor();assert.match(await popup.locator('body').textContent(),/三个方向选一/);assert.match(await popup.locator('body').textContent(),/焊接方向/);await popup.close();
    console.log('PASS materials-forming three-way rule, mixed-credit protection, JSON and print');
    await go('#/majors?id='+forming.id);
    for(const width of [320,390,768,1440]){
      await page.setViewportSize({width,height:1000});
      for(const theme of ['light','dark']){
        await page.locator(`[data-theme-choice=${theme}]`).click();
        await page.locator('[data-group=X01]').evaluate(n=>n.open=true);await page.locator('[data-group=G06]').evaluate(n=>n.open=true);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
        if(width===390&&theme==='dark'){await page.locator('[data-group=X01]').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'forming-choice-390-dark.png')});}
      }
    }
    assert.deepEqual(errors,[]);console.log('PASS four screen sizes in both themes; no browser errors');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

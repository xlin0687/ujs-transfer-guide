const path=require('node:path'),fs=require('node:fs/promises'),assert=require('node:assert/strict');
const {chromium}=require(path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const base=process.argv[2]||'http://127.0.0.1:5173/';
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:path.join(process.env.USERPROFILE,'AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe')});
  const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
  await context.addInitScript(()=>localStorage.setItem('zhuanxiang-welcome-v1','seen'));
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const catalog=await(await fetch(base+'data/catalog.json')).json();
  const find=name=>catalog.plans.find(p=>p.name===name&&p.track==='普通培养');
  const source=find('车辆工程'),target=find('软件工程'),other=find('财务管理');
  const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('zhuanxiang-v1')));
  async function ready(){await page.locator('#target-major-open:not([disabled])').waitFor();if(await page.locator('#welcome-dialog[open]').count())await page.locator('#welcome-skip').click();}
  async function go(hash){await page.goto(base+hash);await ready();}
  async function choose(prefix,p){await page.locator('#'+prefix+'-open').click();await page.locator('#'+(prefix==='my-major'?'profile':'target-profile')+'-college').selectOption(p.college);await page.locator('#'+(prefix==='my-major'?'profile':'target-profile')+'-plan').selectOption(p.id);await page.locator('#'+prefix+'-form button[type=submit]').click();await page.waitForFunction(([key,id])=>JSON.parse(localStorage.getItem('zhuanxiang-v1'))[key]===id,[prefix==='my-major'?'myMajor':'targetMajor',p.id]);}
  try{
    await go('#/flow');
    await choose('my-major',source);await choose('target-major',target);
    await page.reload();await ready();
    await page.locator('.target-major-banner strong').filter({hasText:target.name}).waitFor();
    assert.equal((await state()).myMajor,source.id);assert.deepEqual((await state()).favorites,[]);
    console.log('PASS independent source/target settings persist on the home page');
    await go('#/compare');await page.locator('#target-plan').waitFor();
    assert.equal(await page.locator('#source-plan').inputValue(),source.id);assert.equal(await page.locator('#target-plan').inputValue(),target.id);
    await page.locator('#target-plan').selectOption(other.id);await page.waitForFunction(id=>document.querySelector('#target-plan')?.value===id,other.id);
    assert.equal((await state()).targetMajor,target.id);
    await go('#/compare?target='+other.id);await page.locator('#target-plan').waitFor();assert.equal(await page.locator('#target-plan').inputValue(),other.id);
    await page.locator('[data-set-target-major]').click();await page.waitForFunction(id=>JSON.parse(localStorage.getItem('zhuanxiang-v1')).targetMajor===id,other.id);
    console.log('PASS compare defaults, temporary overrides and explicit target selection');
    await page.locator('#target-major-open').click();await page.locator('#target-profile-college').selectOption(target.college);await page.locator('#target-profile-plan').selectOption(target.id);await page.locator('#target-major-cancel').click();assert.equal((await state()).targetMajor,other.id);
    await go('#/majors?id='+target.id);await page.locator('[data-set-target-major]').click();await page.locator('[data-set-target-major][disabled]').waitFor();assert.equal((await state()).targetMajor,target.id);
    console.log('PASS cancel preserves target and plan detail can set target');
    await go('#/saved');const pending=page.waitForEvent('download');await page.locator('#backup').click();const backup=JSON.parse(await fs.readFile(await(await pending).path(),'utf8'));assert.equal(backup.data.targetMajor,target.id);
    const importData=async data=>{await page.locator('#restore').setInputFiles({name:'records.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});};
    const legacy=structuredClone(backup);delete legacy.data.targetMajor;await importData(legacy);await page.waitForFunction(()=>JSON.parse(localStorage.getItem('zhuanxiang-v1')).targetMajor===null);
    await importData(backup);await page.waitForFunction(id=>JSON.parse(localStorage.getItem('zhuanxiang-v1')).targetMajor===id,target.id);
    const invalid=structuredClone(backup);invalid.data.targetMajor='unknown-plan';await importData(invalid);await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('无法导入'));assert.equal((await state()).targetMajor,target.id);
    console.log('PASS backup restore, legacy records and invalid target rejection');
    let request;
    await page.route('**/api/ask',async route=>{request=route.request().postDataJSON();await route.fulfill({contentType:'application/json',body:JSON.stringify({answer:'已收到目标专业。',sources:[]})});});
    await page.locator('#assistant-launch').click();await page.locator('#ask-input').fill('我决定转入哪个专业？');await page.locator('#ask-form button[type=submit]').click();await page.waitForResponse(r=>r.url().endsWith('/api/ask'));assert.equal(request.profile.targetMajor,target.id);await page.locator('#assistant-close').click();
    console.log('PASS assistant request includes the saved target');
    await fs.mkdir(path.join(__dirname,'../test-results'),{recursive:true});
    for(const width of [1440,1024,768,390,320]){
      await page.setViewportSize({width,height:1000});await go('#/flow');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow at ${width}`);
      await page.locator('#target-major-open').click();assert.ok(await page.locator('#target-major-dialog').isVisible());await page.locator('#target-major-cancel').click();
      if(width===1440||width===390)await page.screenshot({path:path.join(__dirname,`../test-results/target-major-${width}.png`),fullPage:false});
    }
    console.log('PASS target settings and layout at five desktop/tablet/mobile widths');
    await page.locator('#target-major-open').click();await page.locator('#target-major-clear').click();assert.equal((await state()).targetMajor,null);assert.equal((await state()).myMajor,source.id);
    assert.deepEqual(errors,[]);console.log('PASS clearing only affects target; no browser errors');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

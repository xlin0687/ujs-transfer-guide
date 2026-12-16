import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isVisiblePlan, visibleCatalog } from '../src/plan-visibility.js';

test('hide the five requested variants while retaining ordinary versions of the same programs',async()=>{
  const source=JSON.parse(await readFile(new URL('../public/data/catalog.json',import.meta.url),'utf8'));
  const before=JSON.stringify(source);
  const result=visibleCatalog(source);
  assert.equal(result.plans.length,89);
  const removed=source.plans.filter(p=>!result.plans.includes(p));
  assert.equal(removed.filter(p=>p.track==='第二学士学位').length,2);
  assert.deepEqual(removed.filter(p=>p.track!=='第二学士学位').map(p=>p.track).sort(),['卓越','吴仲华班','拔尖计划']);
  for(const name of ['公共事业管理','计算机科学与技术','能源与动力工程']){
    assert.equal(result.plans.filter(p=>p.name===name&&p.track==='普通培养').length,1);
  }
  assert.equal(JSON.stringify(source),before);
  assert.equal(result.courseCount,result.plans.reduce((total,p)=>total+p.courseCount,0));
});

test('recognize both name and track markers, including the supplied spelling of Wu Zhonghua',()=>{
  for(const plan of [{name:'公共事业管理',track:'第二学士学位'},{name:'能源与动力工程(卓越)'},{name:'能源与动力工程（吴中华班）'},{name:'能源与动力工程（吴仲华班）'},{name:'计算机科学与技术(拔尖计划)'}])assert.equal(isVisiblePlan(plan),false);
  assert.equal(isVisiblePlan({name:'汉语言文学（师范）',track:'师范'}),true);
});

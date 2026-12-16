import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { aCategoryNames, transferCategory, categoryMajorName } from '../src/transfer-categories.js';

test('2026 category reference retains the sixteen A majors in the supplied handbook', async () => {
  const catalog=JSON.parse(await readFile(new URL('../public/data/catalog.json',import.meta.url),'utf8'));
  const ordinary=catalog.plans.filter(p=>p.track==='普通培养'||p.track==='师范');
  const aMajors=ordinary.filter(p=>transferCategory(p)==='A').map(p=>p.name).sort();
  assert.deepEqual(aMajors,[...aCategoryNames].sort());
  assert.equal(transferCategory({name:'机械电子工程'}),'B');
  assert.equal(transferCategory({name:'车辆工程'}),'B');
});

test('Chinese teacher training and general Chinese remain distinct despite sharing a program code',()=>{
  assert.equal(transferCategory({name:'汉语言文学',code:'050101'}),'B');
  assert.equal(transferCategory({name:'汉语言文学(师范)',code:'050101'}),'A');
});

test('special curricula keep their names while inheriting only the parent major category',()=>{
  const honors={name:'计算机科学与技术（拔尖计划）',track:'拔尖计划'};
  assert.equal(categoryMajorName(honors),'计算机科学与技术');
  assert.equal(transferCategory(honors),'A');
  assert.equal(honors.name,'计算机科学与技术（拔尖计划）');
  assert.equal(transferCategory({name:'能源与动力工程（吴仲华班）',track:'吴仲华班'}),'B');
});

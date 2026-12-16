import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { comparePlans } from '../src/compare.js';
import { recalculateReferenceGaps } from '../scripts/recalculate-reference-gaps.mjs';

const dataRoot=new URL('../public/data/',import.meta.url);
const readJson=async url=>JSON.parse(await readFile(url,'utf8'));

test('every published website gap uses the current engine while supplied values and identities survive',async()=>{
  const [source,catalog]=await Promise.all([readJson(new URL('downgrade-reference.json',dataRoot)),readJson(new URL('catalog.json',dataRoot))]);
  const before=JSON.stringify(source);
  const {data,summary}=await recalculateReferenceGaps(source,{catalog,loadPlan:id=>readJson(new URL(`plans/${id}.json`,dataRoot))});
  assert.equal(JSON.stringify(source),before);
  assert.equal(data.rows.length,655);
  assert.equal(summary.recomputedCount,645);
  assert.equal(summary.suppliedCount,10);
  assert.equal(summary.changedCount,0,'发布列表的学分差已与当前引擎一致');
  assert.equal(data.rows.filter(row=>row.firstYearComparable).length,564);
  assert.ok(data.rows.every(row=>row.gap>=19));
  assert.equal(data.meta.rowCount,data.rows.length);
  assert.equal(data.meta.minimumGap,19);
  assert.equal(data.meta.excludedBelowMinimumCount,189);
  assert.deepEqual(data.meta,source.meta,'重复构建不累加删除数或改变统计');
  for(const annual of data.meta.annual)assert.equal(annual.inputPairCount,annual.rowCount+annual.excludedMissingPlanCount+annual.excludedBelowMinimumCount);
  assert.equal(data.meta.excludedMissingPlanCount,242);
  assert.equal(data.meta.replacementPolicy.higherLevelOverridesCredits,true);
  assert.deepEqual(data.rows.filter(row=>row.provenance==='supplied'),source.rows.filter(row=>row.provenance==='supplied'));
  assert.deepEqual(data.rows.map(({gap,...identity})=>identity),source.rows.map(({gap,...identity})=>identity));
  for(const row of data.rows.filter(row=>row.provenance==='website')){
    const [original,target]=await Promise.all([readJson(new URL(`plans/${row.originalPlanId}.json`,dataRoot)),readJson(new URL(`plans/${row.targetPlanId}.json`,dataRoot))]);
    assert.equal(row.gap,comparePlans(original,target,{scope:'2'}).missingRequiredCredits);
  }
  assert.equal(data.rows.find(row=>row.year===2026&&row.originalMajor==='数据计算及应用'&&row.targetMajor==='信息安全').gap,19.5);
  assert.equal(data.rows.find(row=>row.year===2026&&row.originalMajor==='自动化'&&row.targetMajor==='工业设计').gap,20.5);
});

test('stale imports are recalculated rather than copied; unresolvable website rows cannot become zeros',async()=>{
  const course=(id,name,credits)=>({id,name,code:id,kind:'课程',credits,hours:credits*16,nature:'必修',semester:1});
  const source={meta:{},rows:[{year:2026,originalMajor:'甲',targetMajor:'乙',originalPlanId:'s',targetPlanId:'t',provenance:'website',gap:30},...[18.5,19,19.5].map(gap=>({year:2026,provenance:'supplied',gap}))]};
  const catalog={plans:[{id:'s'},{id:'t'}]};
  const plans={s:{courses:[course('a','高等数学A(I)',5)]},t:{courses:[course('c','高等数学C(I)',4)]}};
  const {data,summary}=await recalculateReferenceGaps(source,{catalog,loadPlan:id=>plans[id]});
  assert.deepEqual(data.rows.map(row=>row.gap),[19,19.5]);
  assert.equal(summary.removedBelowMinimumCount,2,'按重新计算的学分差删除记录，保留恰好19的记录');
  assert.equal(data.meta.excludedBelowMinimumCount,2);
  assert.equal(data.meta.annual[0].excludedBelowMinimumCount,2);
  assert.equal(summary.decreasedCount,1);
  assert.deepEqual((await recalculateReferenceGaps(data,{catalog,loadPlan:id=>plans[id]})).data,data);
  await assert.rejects(()=>recalculateReferenceGaps({...source,rows:[{...source.rows[0],originalPlanId:'missing'}]},{catalog,loadPlan:id=>plans[id]}),/未收录/);
});

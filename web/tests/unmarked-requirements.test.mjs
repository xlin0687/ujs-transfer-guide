import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { comparePlans, electiveProgress } from '../src/compare.js';
import { reviewIssues } from '../src/issue-review.js';
import { groupRequirements, electiveReport, printElectives } from '../src/curriculum-ui.js';
const catalog=JSON.parse(readFileSync(new URL('../public/data/catalog.json',import.meta.url)));
const plan=name=>{const p=catalog.plans.find(p=>p.name===name);return JSON.parse(readFileSync(new URL(`../public/data/plans/${p.id}.json`,import.meta.url)));};
const contexts=[['工业设计','G07','G08',4,11],['新能源汽车工程','G05','G06',5,4],['机器人工程','G07','G08',2,4],['生物技术','G06','G07',3,10],['软件工程','G07','G05',3,11],['食品质量与安全','G07','G08',3,6]];

test('six blank requirement blocks do not gain quotas or satisfy adjacent quota blocks',()=>{
  for(const [name,id,quotaId,count,quota] of contexts){
    const p=plan(name),g=p.groups.find(g=>g['组编号']===id);
    assert.equal(g.optional,true,name);assert.equal(g['最低学分'],null);assert.equal(g.memberIds.length,count);
    const progress=electiveProgress(p,comparePlans(p,p,{scope:'all',passedIds:g.memberIds}));
    const optional=progress.find(r=>r.group===g),required=progress.find(r=>r.group['组编号']===quotaId);
    assert.equal(optional.remaining,null);assert.equal(optional.complete,null);
    assert.equal(required.satisfied,0);assert.equal(required.remaining,quota,name);
    assert.equal(reviewIssues(p).filter(n=>n.kind==='calculation'&&n.type==='选修组要求未标注').length,0,name);
    assert.doesNotMatch(printElectives(electiveReport([optional])),/待确认|暂不自动计算|要求未明确/);
  }
});

test('materials forming has three distinct five-course eleven-credit directions',()=>{
  const p=plan('材料成型及控制工程'),choice=p.electiveChoices[0];
  assert.equal(choice.groupIds.length,3);assert.equal(choice.minimum,11);
  const members=choice.groupIds.map(id=>p.groups.find(g=>g['组编号']===id));
  assert.deepEqual(members.map(g=>g.label),['铸造方向','锻压方向','焊接方向']);
  assert.equal(new Set(members.flatMap(g=>g.memberIds)).size,15);
  for(const g of members){
    assert.equal(g.memberIds.length,5);assert.equal(g['最低学分'],11);assert.notEqual(g.optional,true);
    const outcome=electiveProgress(p,comparePlans(p,p,{scope:'all',passedIds:g.memberIds})).find(r=>r.group['组编号']===choice.id);
    assert.equal(outcome.simple,true);assert.equal(outcome.satisfied,11);assert.equal(outcome.complete,true);
    for(const id of g.memberIds)assert.equal(p.courses.find(c=>c.id===id).group,g['组编号']);
  }
  assert.match(groupRequirements(p),/三个方向选一/);
});

test('materials forming cannot mix credits across three directions',()=>{
  const p=plan('材料成型及控制工程'),choice=p.electiveChoices[0];
  const ids=choice.groupIds.map(id=>p.groups.find(g=>g['组编号']===id).memberIds[0]);
  const outcome=electiveProgress(p,comparePlans(p,p,{scope:'all',passedIds:ids})).find(r=>r.group['组编号']===choice.id);
  assert.equal(outcome.satisfied,3);assert.equal(outcome.remaining,8);assert.equal(outcome.complete,false);
  const exported=electiveReport([outcome])[0];
  assert.equal(exported.selectionLabel,'三个方向选一');assert.equal(exported.alternatives.length,3);
  assert.match(printElectives([exported]),/三个方向选一/);
});

test('food-safety inference is distinguishable from verified PDF context',()=>{
  const p=plan('食品质量与安全'),g=p.groups.find(g=>g['组编号']==='G07');
  assert.equal(g.requirementBasis.source,'课程表提取记录上下文推断');
  assert.equal(plan('工业设计').groups.find(g=>g['组编号']==='G07').requirementBasis.source,'PDF课程表上下文核对');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculateCreditSummary } from '../src/credit-summary.js';
import { reviewIssues, reviewSummary } from '../src/issue-review.js';
import { directionChoices } from '../src/curriculum.js';

const catalog=JSON.parse(readFileSync(new URL('../public/data/catalog.json',import.meta.url)));
const plans=catalog.plans.map(p=>JSON.parse(readFileSync(new URL(`../public/data/plans/${p.id}.json`,import.meta.url))));
const clinical=plans.find(p=>p.name==='临床医学');

test('clinical totals are 188 compulsory plus 22 elective, including 33.5 practice credits',()=>{
  const result=calculateCreditSummary(clinical);
  assert.deepEqual(result.rows.map(r=>[r.category,r.required,r.elective,r.total]),[
    ['通识教育',42,10,52],['学科专业基础',52.5,4,56.5],['专业课程',60,4,64],['实验实践环节',33.5,0,33.5],['进阶研学',0,4,4],
  ]);
  assert.equal(result.required,188);assert.equal(result.elective,22);assert.equal(result.total,210);
});

test('all 94 course-detail totals reconcile without reading allocation-table credits',()=>{
  assert.equal(plans.length,94);
  for(const plan of plans){
    const result=calculateCreditSummary(plan);
    assert.equal(result.total,plan.statedCredits,plan.name);
    assert.equal(plan.credits,result.total,plan.name);
    assert.equal(result.required+result.elective,result.total);
    const poisoned=structuredClone(plan);
    poisoned.summary['学分学时分配表']=[{类别:'合计',学分:'99999',必修理论学分:'99999'}];
    assert.deepEqual(calculateCreditSummary(poisoned),result);
  }
});

test('changing a compulsory course changes the calculated total despite unchanged printed subtotals',()=>{
  const plan=structuredClone(clinical);
  plan.courses.find(c=>c.kind==='课程'&&c.nature==='必修').credits+=1;
  assert.equal(calculateCreditSummary(plan).required,189);
  assert.equal(calculateCreditSummary(plan).total,211);
  assert.equal(plan.credits,210);
});

test('elective pool capacity is not counted as required elective credits',()=>{
  const plan=structuredClone(clinical),before=calculateCreditSummary(plan);
  plan.courses.push({...plan.courses.find(c=>c.nature==='选修'),id:'extra-pool',credits:1000});
  const after=calculateCreditSummary(plan);
  assert.equal(after.elective,22);assert.equal(after.total,before.total);
});

test('energy compulsory directions count once and each valid direction totals 170',()=>{
  const plan=plans.find(p=>p.name==='能源与动力工程'),directions=directionChoices(plan);
  assert.equal(directions.length,5);
  assert.equal(calculateCreditSummary(plan).equalDirectionTotals,true);
  for(const d of directions){const result=calculateCreditSummary(plan,d.name);assert.equal(result.required,142);assert.equal(result.elective,28);assert.equal(result.total,170);}
});

test('all 27 allocation discrepancies are resolved without hiding the original audit trail',()=>{
  const notes=plans.flatMap(p=>reviewIssues(p)).filter(n=>n.resolution==='course-details');
  assert.equal(notes.length,27);
  assert(notes.every(n=>n.resolution==='course-details'&&typeof n.computedCredits==='number'&&n.pages.length));
  assert.equal(plans.reduce((n,p)=>n+reviewSummary(p).difference,0),0);
  assert.equal(plans.reduce((n,p)=>n+p.issues.length,0),53);
  assert.equal(reviewSummary(clinical).label,'');
});

test('unknown course credits or absent elective requirements do not become invented zeros',()=>{
  const course={kind:'课程',category:'测试',nature:'必修',credits:null};
  assert.equal(calculateCreditSummary({courses:[course]}).total,null);
  assert.equal(calculateCreditSummary({courses:[{...course,nature:'选修',credits:5}]}).elective,null);
});

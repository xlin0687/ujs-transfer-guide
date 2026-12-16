import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { comparePlans, electiveProgress, actualCourses, creditsOf } from '../src/compare.js';
import { directionChoices, migratePassedIds, groupMembers } from '../src/curriculum.js';
import { groupRequirements, issueDetails } from '../src/curriculum-ui.js';
const catalog=JSON.parse(readFileSync(new URL('../public/data/catalog.json',import.meta.url)));
const plans=catalog.plans.map(p=>JSON.parse(readFileSync(new URL(`../public/data/plans/${p.id}.json`,import.meta.url))));
const plan=name=>plans.find(p=>p.name===name && p.track==='普通培养');
const blank={courses:[],groups:[]};

test('all 94 imported plans retain unique record IDs and bidirectional group references',()=>{
  assert.equal(catalog.schemaVersion,2);assert.equal(plans.length,94);assert.equal(catalog.courseCount,8815);
  for(const p of plans){const byId=new Map(p.courses.map(c=>[c.id,c]));assert.equal(byId.size,p.courses.length);for(const g of p.groups){assert.deepEqual(new Set(g.memberIds),new Set(p.courses.filter(c=>c.group===g['组编号']).map(c=>c.id)));for(const s of g.children){assert.ok(s.memberIds.every(id=>g.memberIds.includes(id)));}}}
});

test('legacy passed-course selections migrate to exact record IDs and stay stable on repeated loading',()=>{
  const p=plan('人力资源管理'),c=p.courses.find(c=>c.legacyIds.length);
  assert.ok(c);assert.deepEqual(migratePassedIds(p,[c.legacyIds[0],c.id,'gone']),[c.id]);assert.deepEqual(migratePassedIds(p,migratePassedIds(p,[c.legacyIds[0]])),[c.id]);
});

test('a duplicate code never credits a different target record in an elective group',()=>{
  const p=plans.find(p=>p.name.includes('吴仲华班'));
  const required=p.courses.find(c=>c.code==='02661048' && c.nature==='必修');
  const elective=p.courses.find(c=>c.code==='02661048' && c.nature==='选修');
  assert.notEqual(required.id,elective.id);
  const r=comparePlans(p,p,{scope:'all',passedIds:[required.id]});
  const g=electiveProgress(p,r).find(x=>x.group.memberIds.includes(elective.id));
  assert.equal(g.satisfied,0);assert.equal(g.remaining,1.5);
});

test('same code and hours with different course names remains pending',()=>{
  const a={id:'s',kind:'课程',code:'00000001',name:'甲',credits:2,hours:32,semester:1,nature:'必修'};
  const r=comparePlans({courses:[a]}, {courses:[{...a,id:'t',name:'乙'}]});assert.equal(r.matched.length,0);assert.equal(r.pending.length,1);
});

test('pharmacy parent minimum can be met while a mandatory child remains unmet',()=>{
  const p=plan('药学'),g=p.groups.find(g=>g['最低学分']===20),last=g.children.at(-1);
  const passed=g.memberIds.filter(id=>!last.memberIds.includes(id));
  const r=comparePlans(p,p,{scope:'all',passedIds:passed});const result=electiveProgress(p,r).find(x=>x.group===g);
  assert.equal(result.simple,true);assert.equal(result.satisfied,20);assert.equal(result.remaining,0);assert.equal(result.children.length,5);assert.equal(result.children.at(-1).remaining,2);assert.equal(result.complete,false);
});

test('pharmacy parent and children count the same credits without adding the child minima',()=>{
  const p=plan('药学'),g=p.groups.find(g=>g['最低学分']===20);const result=electiveProgress(p,comparePlans(p,p,{scope:'all',passedIds:g.memberIds})).find(x=>x.group===g);
  assert.equal(result.complete,true);assert.equal(result.satisfied,20);assert.deepEqual(result.children.map(s=>s.remaining),[0,0,0,0,0]);
});

test('unselected energy directions do not add all five directions to compulsory credits',()=>{
  const p=plan('能源与动力工程');assert.equal(directionChoices(p).length,5);
  const common=comparePlans(blank,p,{scope:'all'}),chosen=comparePlans(blank,p,{scope:'all',targetDirection:'课组A'});
  assert.equal(chosen.missingRequiredCredits-common.missingRequiredCredits,9);assert.equal(chosen.rows.length-common.rows.length,6);
  assert.ok(chosen.rows.every(r=>!r.course.direction || r.course.direction==='课组A'));
});

test('energy direction-linked practice cannot mix courses from different directions',()=>{
  const p=plan('能源与动力工程'),g=p.groups.find(g=>g['所属模块']==='实验实践环节·选修');
  const directionA=groupMembers(p,g).filter(c=>c.direction==='课组A'),directionB=groupMembers(p,g).filter(c=>c.direction==='课组B');
  const r=comparePlans(p,p,{scope:'all',passedIds:[directionA[0].id,directionB[0].id],sourceDirection:'课组A',targetDirection:'课组A'});
  const progress=electiveProgress(p,r).find(x=>x.group===g);assert.equal(progress.satisfied,2);assert.equal(progress.remaining,2);
  assert.equal(electiveProgress(p,comparePlans(p,p,{scope:'all'})).find(x=>x.group===g).simple,false);
});

test('new energy science blocks remain three parallel four-credit requirements',()=>{
  const p=plan('新能源科学与工程');assert.deepEqual(directionChoices(p),[]);
  const report=electiveProgress(p,comparePlans(p,p,{scope:'all'})).filter(g=>g.group['所属模块']==='专业课程·选修');
  assert.equal(report.length,3);assert.ok(report.every(g=>g.simple && g.satisfied===4));
});

test('unresolved module discrepancies are excluded from precise elective progress',()=>{
  const p=plan('物流管理');delete p.ruleResolutions;const progress=electiveProgress(p,comparePlans(p,p,{scope:'all',passedIds:[]})).filter(g=>g.group['所属模块']==='专业课程·选修');
  assert.ok(progress.length);assert.ok(progress.every(g=>!g.simple && g.satisfied===null && g.reason));
});

test('general elective category requirements remain visible without invented passed courses',()=>{
  const p=plan('智能科学与技术'),html=groupRequirements(p);assert.ok(html.includes('艺术审美类'));assert.ok(html.includes('大国三农类'));assert.ok(html.includes('PDF 第 3 页'));
  const progress=electiveProgress(p,comparePlans(p,p,{scope:'all'}));assert.equal(progress.find(g=>g.group['组编号']==='G01').simple,false);
  assert.equal(creditsOf(actualCourses(p).filter(c=>c.category==='通识教育'&&c.nature==='必修')),45.5);
});

test('review explanations are readable and HTML escaped',()=>{const html=issueDetails([{'类型':'待核对','描述':'<script>x</script>','页码':'PDF第2页','状态':'待核对'}]);assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>'));assert.match(html,/PDF\s*第\s*2\s*页/);});

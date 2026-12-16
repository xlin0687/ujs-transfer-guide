import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { comparePlans, electiveProgress } from '../src/compare.js';
import { groupRequirements, electiveReport, printElectives, issueDetails } from '../src/curriculum-ui.js';
import { reviewIssues, reviewSummary } from '../src/issue-review.js';
import { courseCodeText } from '../src/ui.js';
import { calculateCreditSummary } from '../src/credit-summary.js';
const catalog=JSON.parse(readFileSync(new URL('../public/data/catalog.json',import.meta.url)));
const plan=name=>{const entry=catalog.plans.find(p=>p.name===name);return JSON.parse(readFileSync(new URL(`../public/data/plans/${entry.id}.json`,import.meta.url)));};
const report=(p,ids)=>electiveProgress(p,comparePlans(p,p,{scope:'all',passedIds:ids}));

test('logistics combines all professional electives into one eleven-credit pool',()=>{
  const p=plan('物流管理'),pool=p.groups.find(g=>g['组编号']==='G07');
  assert.equal(p.groups.filter(g=>g['所属模块']==='专业课程·选修').length,1);
  assert.equal(pool.memberIds.length,10);assert.equal(p.electiveChoices,undefined);
  const partial=report(p,pool.memberIds.slice(0,2)).find(g=>g.group===pool);
  assert.equal(partial.simple,true);assert.equal(partial.satisfied,5);assert.equal(partial.remaining,6);
  const combined=report(p,pool.memberIds.slice(0,5)).find(g=>g.group===pool);
  assert.equal(combined.simple,true);assert.equal(combined.satisfied,11);assert.equal(combined.remaining,0);assert.equal(combined.complete,true);
  assert(p.courses.filter(c=>pool.memberIds.includes(c.id)).every(c=>c.group==='G07'));
  const summary=calculateCreditSummary(p);
  assert.equal(summary.rows.find(r=>r.category==='专业课程').elective,11);assert.equal(summary.total,160);
  assert.doesNotMatch(groupRequirements(p),/二选一/);
  const json=electiveReport([combined])[0];
  assert.equal(json.minimum,11);assert.equal(json.selection,undefined);
  assert.doesNotMatch(printElectives([json]),/两组二选一/);
  assert.equal(reviewIssues(p).filter(n=>n.kind==='calculation').length,0);
});

test('mechatronics accepts any one four-credit block and separately requires both shared modules',()=>{
  const p=plan('机械电子工程'),branchIds=['G07','G08','G09','G10'];
  const economics=p.groups.find(g=>g['组编号']==='G11'),platform=p.groups.find(g=>g['组编号']==='G12');
  for(const id of branchIds){
    const branch=p.groups.find(g=>g['组编号']===id);
    const ids=branch.memberIds.slice(0,2);
    const partial=report(p,ids),choice=partial.find(g=>g.group['组编号']==='X01');
    assert(choice.simple);assert.equal(choice.satisfied,4);assert.equal(choice.remaining,0);assert.equal(choice.complete,true);
    assert.equal(partial.find(g=>g.group===economics).remaining,1);
    assert.equal(partial.find(g=>g.group===platform).remaining,2);
    const complete=report(p,[...ids,economics.memberIds[0],platform.memberIds[0]]);
    const professional=complete.filter(g=>g.group['所属模块']==='专业课程·选修');
    assert.equal(professional.length,3);assert(professional.every(g=>g.simple&&g.complete));
  }
  assert.equal(economics.requiredModule,true);assert.equal(platform.requiredModule,true);
  const summary=calculateCreditSummary(p);
  assert.equal(summary.rows.find(r=>r.category==='专业课程').elective,7);
  assert.equal(summary.total,170);assert.equal(reviewSummary(p).calculation,0);
});

test('mechatronics cannot combine credits across the four alternative blocks and exports the same rule',()=>{
  const p=plan('机械电子工程'),branches=['G07','G08','G09','G10'].map(id=>p.groups.find(g=>g['组编号']===id));
  const progress=report(p,branches.map(g=>g.memberIds[0])),choice=progress.find(g=>g.group['组编号']==='X01');
  assert.equal(choice.satisfied,2);assert.equal(choice.remaining,2);assert.equal(choice.complete,false);
  const exported=electiveReport(progress),selection=exported.find(g=>g.id==='X01');
  assert.equal(selection.alternatives.length,4);assert.equal(selection.selectionLabel,'四组选一');
  const html=groupRequirements(p,progress),printed=printElectives(exported);
  for(const text of ['四组选一','机电模块','液压模块','机器人模块','医疗装备模块','经济管理模块','学院共建专业选修平台','必选']){
    assert(html.includes(text));assert(printed.includes(text));
  }
});

test('transportation requires ten credits in either branch, not both branches',()=>{
  const p=plan('交通运输');
  for(const id of ['G06','G07']){
    const branch=p.groups.find(g=>g['组编号']===id);
    const progress=report(p,branch.memberIds.slice(0,5));
    const choice=progress.find(g=>g.group['组编号']==='X01');
    assert(choice.simple);assert.equal(choice.satisfied,10);assert.equal(choice.remaining,0);assert.equal(choice.complete,true);
    assert.equal(progress.filter(g=>['G06','G07'].includes(g.group['组编号'])).length,0);
  }
  assert.equal(reviewSummary(p).calculation,0);
});

test('credits from separate transportation branches cannot be mixed to satisfy ten',()=>{
  const p=plan('交通运输'),a=p.groups.find(g=>g['组编号']==='G06'),b=p.groups.find(g=>g['组编号']==='G07');
  const choice=report(p,[...a.memberIds.slice(0,3),...b.memberIds.slice(0,2)]).find(g=>g.group['组编号']==='X01');
  assert.equal(choice.satisfied,6);assert.equal(choice.remaining,4);assert.equal(choice.complete,false);
  assert.deepEqual(choice.alternatives.map(g=>g.satisfied),[6,4]);
  const json=electiveReport([choice])[0];
  assert.equal(json.minimum,10);assert.equal(json.selection,'one-of');assert.equal(json.alternatives.length,2);
  assert.match(printElectives([json]),/两组二选一/);
  assert.match(groupRequirements(p,[choice]),/两组二选一/);
});

test('product design requires eleven credits only from the nine specified courses',()=>{
  const p=plan('产品设计'),required=p.groups.find(g=>g['组编号']==='G07'),optional=p.groups.find(g=>g['组编号']==='G09');
  assert.equal(required.memberIds.length,9);assert.equal(required['最低学分'],11);
  assert.equal(optional.memberIds.length,2);assert.equal(optional.optional,true);assert.equal(optional['最低学分'],null);
  const progress=report(p,optional.memberIds),g=progress.find(g=>g.group===required),o=progress.find(g=>g.group===optional);
  assert.equal(g.satisfied,0);assert.equal(g.remaining,11);assert.equal(o.optional,true);assert.equal(o.remaining,null);assert.equal(o.complete,null);
  const completed=report(p,required.memberIds).find(g=>g.group===required);
  assert.equal(completed.satisfied,11);assert.equal(completed.complete,true);
  assert.equal(reviewSummary(p).calculation,0);
});

test('unrequired groups are described without an invented quota or pending warning',()=>{
  for(const [name,id] of [['产品设计','G09'],['信息管理与信息系统','G06']]){
    const p=plan(name),progress=report(p,[]),g=progress.find(g=>g.group['组编号']===id);
    const printed=printElectives(electiveReport([g]));
    assert.match(printed,/无最低学分要求/);assert.doesNotMatch(printed,/暂不自动计算|要求未明确/);
    assert.equal(g.satisfied,null);assert.equal(g.remaining,null);assert.equal(g.complete,null);
  }
});

test('information systems suppresses the explicitly ignored requirement and missing-code notices',()=>{
  const p=plan('信息管理与信息系统'),notes=reviewIssues(p),html=issueDetails(notes);
  assert.equal(notes.filter(n=>n.kind==='ignored').length,1);
  assert.doesNotMatch(html,/选修组要求未标注|课程代码缺失/);
  assert.equal(reviewSummary(p).calculation,0);assert.equal(reviewSummary(p).source,0);
  const courses=p.courses.filter(c=>c.kind==='课程'&&!c.code);
  assert.equal(courses.length,3);
  assert(courses.every(c=>c.code===null&&courseCodeText(c)===''));
  const progress=comparePlans(p,p,{scope:'all',passedIds:courses.map(c=>c.id)});
  assert(progress.rows.filter(r=>!r.course.code).every(r=>r.status!=='matched'));
});

test('other majors also display blank missing codes while keeping unconfirmed requirement protection',()=>{
  const p=plan('微电子科学与工程'),c=p.courses.find(c=>c.kind==='课程'&&!c.code);
  assert.equal(courseCodeText(c),'');
  const logistics=plan('物流管理');delete logistics.ruleResolutions;
  assert(report(logistics,[]).filter(g=>g.group['所属模块']==='专业课程·选修').every(g=>!g.simple&&g.remaining===null));
});

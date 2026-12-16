import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { comparePlans, electiveProgress } from '../src/compare.js';
import { foundationalCourse, foundationalReplacementPolicy } from '../src/foundational-replacements.js';
import { comparisonSourceHtml } from '../src/comparison-ui.js';

const c=(id,name,credits,changes={})=>({id,code:id,kind:'课程',name,credits,hours:credits*16,weeks:null,semester:1,nature:'必修',...changes});
const p=(courses,groups=[])=>({courses,groups});
const compare=(source,target,options={})=>comparePlans(p(source),p(target),{scope:'all',...options});

test('A replaces C volume by volume and only target credits are removed from remaining study',()=>{
  const result=compare([c('s1','高等数学A(I)',5),c('s2','高等数学A(II)',6)],[c('t1','高等数学C(I)',4),c('t2','高等数学C(II)',3),c('other','线性代数',2)]);
  assert.equal(result.replaceable.length,2);
  assert.equal(result.replaceableRequiredCredits,7);
  assert.equal(result.missingRequiredCredits,2);
  assert.equal(result.extra.length,0);
  assert.equal(result.pending.length,0);
});

test('confirmed hierarchy overrides lower numeric credits, never in reverse',()=>{
  assert.equal(foundationalReplacementPolicy.higherLevelOverridesCredits,true);
  for(const [high,low] of [['数学分析(II)','工科数学分析(II)'],['工科数学分析(II)','高等数学A(II)'],['数学分析(II)','高等数学A(II)'],['高等数学A(II)','高等数学B(II)'],['高等数学B(II)','高等数学C(II)'],['高等数学D','高等数学E']]){
    const forward=compare([c('s',high,3)],[c('t',low,6)]);
    assert.equal(forward.replaceable.length,1,`${high} -> ${low}`);
    assert.equal(forward.missingRequiredCredits,0);
    assert.equal(forward.replaceableRequiredCredits,6);
    const reverse=compare([c('s',low,9)],[c('t',high,3)]);
    assert.equal(reverse.replaceable.length,0,`${low} must not replace ${high}`);
    assert.equal(reverse.missingRequiredCredits,3);
  }
});

test('same-level substitutions require sufficient credits and accept normalized volume notation',()=>{
  for(const name of ['高数A1','高等数学Ａ（Ⅰ）','高等数学A（一）','高等数学A上']){
    const result=compare([c('s',name,5)],[c('t','高等数学A(I)',4)]);
    assert.equal(result.replaceable.length,1,name);
  }
  assert.equal(compare([c('s','高等数学A(I)',3)],[c('t','高等数学A(I)',5)]).pending.length,1);
  assert.equal(compare([c('s','高等数学A(I)',4)],[c('t','高等数学A(I)',4)]).replaceable.length,1);
});

test('different volumes, unrelated subjects and unknown credits cannot acquire replacement credit',()=>{
  for(const [source,target] of [
    [c('s','数学分析(I)',6),c('t','高等数学C(II)',3)],
    [c('s','数学分析(III)',5),c('t','高等数学C(II)',3)],
    [c('s','数学分析选讲',8),c('t','高等数学C(I)',4)],
    [c('s','大学物理A(I)',4),c('t','高等数学C(I)',3)],
    [c('s','高等数学A(I)',null),c('t','高等数学C(I)',3)],
    [c('s','高等数学A(I)',5,{weeks:1}),c('t','高等数学C(I)',3)],
  ])assert.equal(compare([source],[target]).replaceable.length,0);
});

test('direct correspondence is reserved before replacement even when the lower target comes first',()=>{
  const source=c('s','高等数学A(I)',5);
  const result=compare([source],[c('low','高等数学C(I)',4),{...source,id:'direct'}]);
  assert.equal(result.matched.length,1);
  assert.equal(result.matched[0].course.id,'direct');
  assert.equal(result.replaceable.length,0);
  assert.equal(result.missingRequiredCredits,4);
});

test('replacement allocation covers both targets without reusing one source or depending on target order',()=>{
  const sources=[c('s1','数学分析(I)',6),c('s2','高等数学A(I)',5)];
  const targets=[c('t1','高等数学C(I)',4),c('t2','工科数学分析(I)',6)];
  for(const target of [targets,[...targets].reverse()]){
    const result=compare(sources,target);
    assert.equal(result.replaceable.length,2);
    assert.equal(new Set(result.replaceable.map(r=>r.source.id)).size,2);
    assert.equal(result.missingRequiredCredits,0);
  }
  assert.equal(compare(sources.slice(0,1),targets).replaceable.length,1);
});

test('personal mode only credits passed courses and planned scope excludes later source courses',()=>{
  const source=c('s','高等数学A(I)',5);
  const target=c('t','高等数学C(I)',4);
  assert.equal(compare([source],[target],{passedIds:[]}).missingRequiredCredits,4);
  assert.equal(compare([source],[target],{passedIds:['s']}).missingRequiredCredits,0);
  assert.equal(compare([{...source,semester:3}],[target],{scope:'2'}).replaceable.length,0);
  assert.equal(compare([],[target],{passedIds:[],extras:[source]}).replaceable.length,1);
});

test('theory physics respects hierarchy, numbered volumes and the provided D-to-second-volume exception',()=>{
  for(const target of ['大学物理B(I)','大学物理C(I)'])assert.equal(compare([c('s','大学物理A(I)',3.5)],[c('t',target,3)]).replaceable.length,1);
  assert.equal(compare([c('s','大学物理C(I)',4)],[c('t','大学物理A(I)',3.5)]).replaceable.length,0);
  assert.equal(compare([c('s','大学物理D',3.5)],[c('t','大学物理A(II)',3.5)]).replaceable.length,1);
  assert.equal(compare([c('s','大学物理D',3.5)],[c('t','大学物理A(I)',3.5)]).replaceable.length,0);
  assert.equal(compare([c('s','大学物理A(I)',3.5)],[c('t','大学物理C(II)',2.5)]).replaceable.length,0);
});

test('two numbered volumes can jointly replace a complete course, and one volume cannot stand for both',()=>{
  const source=[c('s1','大学物理A(I)',3.5),c('s2','大学物理A(II)',3.5)];
  const target=c('t','大学物理D',3.5);
  const result=compare(source,[target]);
  assert.equal(result.replaceable.length,1);
  assert.equal(result.replaceable[0].sources.length,2);
  assert.equal(result.missingRequiredCredits,0);
  assert.equal(result.extra.length,0);
  assert.equal(compare(source.slice(0,1),[target]).replaceable.length,0);
  assert.equal(compare(source,[target],{passedIds:['s1']}).replaceable.length,0);
  const math=compare([c('m1','高等数学A(I)',5),c('m2','高等数学A(II)',6)],[c('d','高等数学D',4)]);
  assert.equal(math.replaceable[0].sources.length,2);
  assert.match(comparisonSourceHtml(result.replaceable[0]),/大学物理A\(I\).*大学物理A\(II\)/s);
});

test('physics laboratory courses keep their separate rules rather than inheriting theory substitutions',()=>{
  assert.equal(foundationalCourse(c('s','大学物理实验A(I)',1)),null);
  assert.equal(compare([c('s','大学物理实验A(I)',1)],[c('t','大学物理实验B(I)',0.5)]).replaceable.length,0);
  assert.equal(compare([c('s','大学物理实验D',1)],[c('t','大学物理A(II)',3.5)]).replaceable.length,0);
});

test('covered elective targets can count once toward a group, without surplus source credits',()=>{
  const source=p([c('s','高等数学A(I)',5)]);
  const target=p([c('t','高等数学C(I)',4,{nature:'选修',group:'G1'})],[{'组编号':'G1',memberIds:['t'],'包含课程':['t'],'最低学分':4,'完整选择规则':'选修4学分'}]);
  const result=electiveProgress(target,comparePlans(source,target,{scope:'all'}));
  assert.equal(result[0].satisfied,4);
  assert.equal(result[0].remaining,0);
});

test('real mathematics and engineering plans follow the confirmed five-credit to six-credit rule',async()=>{
  const catalog=JSON.parse(await readFile(new URL('../public/data/catalog.json',import.meta.url),'utf8'));
  const load=async name=>JSON.parse(await readFile(new URL(`../public/data/plans/${catalog.plans.find(p=>p.name===name&&p.track==='普通培养').id}.json`,import.meta.url),'utf8'));
  const [math,traffic]=await Promise.all([load('数学与应用数学'),load('交通工程')]);
  const result=comparePlans(math,traffic);
  const row=result.rows.find(r=>r.course.name==='高等数学A(II)');
  assert.equal(row.source.name,'数学分析(II)');
  assert.equal(row.source.credits,5);
  assert.equal(row.course.credits,6);
  assert.equal(row.status,'replaceable');
  assert(result.replaceableRequiredCredits>=11);
});

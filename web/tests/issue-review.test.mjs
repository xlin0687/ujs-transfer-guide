import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reviewIssue, reviewIssues, reviewSummary } from '../src/issue-review.js';
import { issueDetails } from '../src/curriculum-ui.js';
import { comparePlans, electiveProgress } from '../src/compare.js';

const catalog = JSON.parse(readFileSync(new URL('../public/data/catalog.json', import.meta.url)));
const plans = catalog.plans.map(p => JSON.parse(readFileSync(new URL(`../public/data/plans/${p.id}.json`, import.meta.url))));

test('all source records remain visible and each has an explicit use impact', () => {
  assert.equal(plans.flatMap(p => reviewIssues(p)).length, 53);
  for (const p of plans) {
    const original = JSON.stringify(p.issues);
    const notes = reviewIssues(p);
    assert.equal(notes.length, p.issues.length);
    assert(notes.every(n => n.detail && n.impact && n.status));
    assert.equal(JSON.stringify(p.issues), original);
    const counts = reviewSummary(p);
    assert.equal(counts.calculation + counts.difference + counts.source + counts.pending + counts.resolved + counts.ignored, p.issues.length);
  }
});

test('allocation discrepancies resolve to independently computed course credits', () => {
  const clinical = plans.find(p => p.name === '临床医学');
  const notes = reviewIssues(clinical);
  assert.equal(notes.length, 3);
  assert(notes.every(n => n.kind === 'resolved' && n.status === '已按课程明细核算'));
  assert.deepEqual(notes.map(n => n.pages), [[5], [6], [7,8]]);
  assert.equal(notes.at(-1).computedCredits, 33.5);assert.equal(notes.at(-1).allocationCredits, 60);
  const html = issueDetails(notes);
  assert.match(html, /#page=8/);
  assert.match(html, /分配表的差异数值不参与计算/);
  assert.doesNotMatch(html, /表间数值待确认/);
});

test('changed data or a different plan cannot silently inherit verification', () => {
  const clinical = plans.find(p => p.name === '临床医学');
  assert.equal(reviewIssue({...clinical, name:'其他专业'}, clinical.issues[0]).verifiedAt, null);
  assert.equal(reviewIssue(clinical, {...clinical.issues[0], 描述: clinical.issues[0]['描述'].replace('42.0','43.0')}).verifiedAt, null);
  const unreviewed = plans.find(p => p.name === '信息安全');
  assert(reviewIssues(unreviewed).every(n => n.verifiedAt === null && n.status === '已按课程明细核算' && n.computedCredits === 28.5));
});

test('confirmed duplicate codes are source information while raw audit status is preserved', () => {
  const wu = plans.find(p => p.name.includes('吴仲华班'));
  const note = reviewIssues(wu).find(n => /代码重复/.test(n.type));
  assert.equal(note.kind, 'source');
  assert.equal(note.status, '已核实原文情况');
  assert.equal(note.originalStatus, '待核对');
  assert.deepEqual(note.pages, [5]);
  assert.match(note.detail, /叶轮机械原理课程设计.*能源与动力实验过程实践/);
  assert.equal(wu.courses.filter(c => c.code === '02661048').length, 2);
});

test('missing-code issues are withdrawn globally while courses remain available', () => {
  const micro = plans.find(p => p.name === '微电子科学与工程');
  const summary = reviewSummary(micro);
  assert.equal(summary.source, 0);
  assert.equal(summary.pending, 0);
  assert.equal(summary.calculation, 0);
  assert.doesNotMatch(summary.message, /待确认|不计算/);
  assert.deepEqual(reviewIssues(micro),[]);
  assert.equal(micro.courses.filter(c=>c.kind==='课程'&&!c.code).length,2);
  assert.equal(reviewIssue(micro,{'类型':'课程代码缺失','描述':'legacy record'}).kind,'ignored');
  for(const p of plans)assert(p.issues.every(i=>i['类型']!=='课程代码缺失'));
});

test('unresolved rules stay blocked without altering source courses or credit requirements', () => {
  const logistics = structuredClone(plans.find(p => p.name === '物流管理'));
  delete logistics.ruleResolutions;
  const notes = reviewIssues(logistics);
  assert.equal(notes.filter(n => n.kind === 'calculation' && n.verifiedAt === null).length,2);
  assert.equal(notes.filter(n => n.resolution === 'user-confirmed').length,0);
  const progress = electiveProgress(logistics, comparePlans(logistics, logistics, {scope:'all',passedIds:[]}));
  const affected = progress.filter(p => p.group['所属模块'] === '专业课程·选修');
  assert(affected.length && affected.every(p => !p.simple && p.satisfied === null));
});

test('raw text and source links remain escaped in rendered and printable explanations', () => {
  const notes = reviewIssues({name:'<img>', attachment:'https://example.com/" onclick="x', issues:[{类型:'<script>', 描述:'<script>x</script>', 页码:'PDF第2页', 状态:'待核对'}]});
  const html = issueDetails(notes);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>|<img>|" onclick=/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { flowSection } from '../src/flow.js';
import { examSection } from '../src/exam-subjects.js';
import { mathPreparationGuide, preparationPage } from '../src/preparation.js';

const mathLink = '#/preparation?subject=math';
const computingLink = '#/preparation?subject=computing';
const computingNames = ['计算机科学与技术', '软件工程', '通信工程', '物联网工程', '信息安全', '智能科学与技术'];
const plans = [...computingNames, '机械设计制造及其自动化', '法学'].map((name, index) => ({
  id: 'plan-' + index, name, track: '普通培养', version: '2024', college: '测试学院',
}));
const [cs, software, communication] = plans;
const mechanical = plans.find(plan => plan.name === '机械设计制造及其自动化');
const law = plans.find(plan => plan.name === '法学');
const links = html => [...html.matchAll(/href="(#\/preparation\?subject=[^"]+)"/g)].map(match => match[1]);
function flowLinks(favorites = [], targetMajor = null) {
  const html = flowSection(plans, favorites, targetMajor);
  assert.match(html, /<div class="flow-preparation-links">/, 'The written-examination step must contain its resource entries.');
  const mathDetails = html.match(/<details\b(?=[^>]*\bid="flow-math-preparation")(?=[^>]*\bclass="[^"]*\bflow-math-preparation\b)[^>]*>([\s\S]*?)<\/details>/);
  assert(mathDetails, 'Math must use its own native details element.');
  assert(!/\sopen(?:[\s=>])/.test(mathDetails[0].split('>')[0] + '>'), 'Math starts collapsed.');
  assert.match(mathDetails[1], /<summary\b[^>]*class="[^"]*\bbtn\b[^\"]*\bsmall\b[^\"]*\bflow-entry-link\b[^\"]*"[^>]*>[\s\S]*?高数/);
  assert(mathDetails[1].includes(mathPreparationGuide()), 'Flow keeps its in-place mathematics advice.');
  assert(!html.includes(`href="${mathLink}"`), 'The flow mathematics control expands in place instead of navigating.');
  return links(html);
}

test('flow keeps a collapsed in-place math guide and reveals computing for each major requiring its comprehensive exam', () => {
  assert.deepEqual(flowLinks(), []);
  for (const plan of plans.slice(0, computingNames.length)) {
    assert.deepEqual(flowLinks([plan.id]), [computingLink], `${plan.name} favorite`);
    assert.deepEqual(flowLinks([], plan.id), [computingLink], `${plan.name} target`);
  }
  assert.deepEqual(flowLinks([mechanical.id, law.id, 'missing-plan'], mechanical.id), []);
  assert.deepEqual(flowLinks([], 'missing-plan'), []);
});

test('computing remains while either a relevant favorite or target exists and disappears when both are cleared', () => {
  assert.deepEqual(flowLinks([cs.id, communication.id], software.id), [computingLink]);
  assert.deepEqual(flowLinks([communication.id], null), [computingLink]);
  assert.deepEqual(flowLinks([mechanical.id], software.id), [computingLink]);
  assert.deepEqual(flowLinks([mechanical.id], null), []);
});

test('major exam sections expose matching resource entries outside collapsed details without a generic interview link', () => {
  for (const plan of plans) {
    const html = examSection(plan);
    const directEntries = html.match(/<div class="exam-preparation-links">([\s\S]*?)<\/div>/)?.[1] || '';
    assert.deepEqual(links(directEntries), computingNames.includes(plan.name) ? [computingLink] : [], plan.name);
    for (const detail of html.matchAll(/<details class="plan-exam-item">([\s\S]*?)<\/details>/g)) {
      assert.deepEqual(links(detail[1]), [], plan.name + ' exam details');
    }
    assert(!html.includes('subject=interview'), plan.name);
    assert.equal(html.includes('智能科学与技术：可以进一步了解什么'), plan.name === '智能科学与技术');
  }
});

const resources = JSON.parse(await readFile(new URL('../public/files/preparation/catalog.json', import.meta.url), 'utf8'));
function checkComputingOnly(html) {
  assert(!html.includes('preparation-tabs'));
  assert(!html.includes('subject=math'));
  assert(!html.includes('preparation-math-guide'));
  assert.match(html, /<h1>笔试备考资料<\/h1>/);
  assert(!html.includes('subject=interview'));
  assert(!html.includes('preparation-interview'));
}

test('the resource page always shows computing, including old math and removed category links', () => {
  for (const options of [undefined, {}, { subject: null }, { subject: '' }, { subject: 'unknown' }, { subject: 'interview' }, { subject: 'math' }]) {
    const html = preparationPage(resources, options);
    checkComputingOnly(html);
    assert.equal([...html.matchAll(/class="preparation-file"/g)].length, resources.files.length);
  }
});

test('computing retains all original files, previews, downloads and the shared video after removing interview', () => {
  const html = preparationPage(resources, { subject: 'computing' });
  checkComputingOnly(html);
  assert.equal([...html.matchAll(/class="preparation-file"/g)].length, resources.files.length);
  for (const file of resources.files) {
    assert(html.includes(`data-resource="${file.id}"`), file.title);
    assert(html.includes(`download="${file.fileName}"`), file.title);
    if (file.format === 'pdf') assert(html.includes(`href="${file.url}" target="_blank"`), file.title);
  }
  assert(html.includes('https://www.bilibili.com/video/BV1YmTd6PEYJ/'));
  assert(!html.includes('class="preparation-math-guide"'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAskContext } from '../src/ask-context.js';
import { sourceLink } from '../src/ui.js';

test('物理实验问答保留替换方向、补实验条件和2026年例外', () => {
  const { context, sources } = buildAskContext({ question: '大物实验D能替换AI吗？BI/CI+BII/CII能换D吗？' });
  assert.match(context, /D可以替换AI/);
  assert.match(context, /避开以下实验：单缝，油滴，声速/);
  assert.match(context, /BI\/CI\+BII\/CII不可以替换D/);
  assert.match(context, /在转专业之前（即2026年之前）/);
  assert.match(context, /三个实验报告/);
  assert.equal(sources.find(source => source.kind === 'provided')?.url, '/files/physics-lab-transfer-2026.docx');
});

test('普通问题不携带无关的大物实验说明', () => {
  const { context, sources } = buildAskContext({ question: '转专业面试怎么准备' });
  assert.doesNotMatch(context, /大学物理实验课程说明原文/);
  assert(!sources.some(source => source.kind === 'provided'));
});

test('原文件来源链接只允许指定本地文档，并转义标题', () => {
  const link = sourceLink({ title: '<img onerror=alert(1)>', url: '/files/physics-lab-transfer-2026.docx' });
  assert.match(link, /download=/);
  assert.doesNotMatch(link, /<img/);
  assert.doesNotMatch(sourceLink({ title: 'unsafe', url: 'javascript:alert(1)' }), /href=/);
});

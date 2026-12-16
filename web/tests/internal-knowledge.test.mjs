import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { loadInternalKnowledge } from '../internal/assistant-knowledge.mjs';
import { buildAskContext, selectKnowledge } from '../src/ask-context.js';

const entries = await loadInternalKnowledge();

test('assistant-only copy preserves the complete user document', async () => {
  const source = await readFile(new URL('../../转专业相关文件/关于降转-2.md', import.meta.url), 'utf8');
  const internal = await readFile(new URL('../internal/knowledge/关于降转-2.md', import.meta.url), 'utf8');
  assert.equal(internal, source);
  assert.equal(entries.length, 8);
});

test('downgrade requests retrieve the specific application and return-to-year guidance', () => {
  assert(selectKnowledge('没有被安排降级，我想主动申请降级怎么办', entries).some(entry => entry.title.includes('主动申请')));
  assert(selectKnowledge('降级后补齐学分能升回原年级吗', entries).some(entry => entry.title.includes('升回')));
  assert(selectKnowledge('转专业结果还没出应该怎么选课', entries).some(entry => entry.title.includes('尚未确定')));
  assert(selectKnowledge('转专业以后社团需要退部吗', entries).some(entry => entry.title.includes('社团')));
});

test('military-training schedule retains the 2025 experience date', () => {
  const entry = entries.find(entry => entry.title.includes('军训'));
  assert.equal(entry.volatile, true);
  assert(entry.body.join('').includes('2025年'));
  assert(entry.body.join('').includes('第五周'));
});

test('internal advice enters the model context without publishing a source or download', () => {
  const { context, sources, stats } = buildAskContext({
    question: '没有安排降级，主动申请降级该找谁', internalKnowledge: entries,
  });
  assert(context.includes('原学院辅导员'));
  assert(context.includes('新学院教学秘书'));
  assert(context.includes('内部经验使用限制'));
  assert(context.includes('不是官方文件'));
  assert(stats.knowledge <= 4);
  assert(!JSON.stringify(sources).includes('降转'));
  assert(!context.includes('关于降转-2.md'));
});

test('irrelevant questions do not retrieve private document sections', () => {
  assert.deepEqual(selectKnowledge('今天南京天气怎么样', entries), []);
  const { context } = buildAskContext({ question: '今天南京天气怎么样', internalKnowledge: entries });
  assert(!context.includes('内部经验使用限制'));
});

test('raw internal materials have no public assets', async () => {
  for (const dir of ['src', 'public', 'dist']) {
    await assert.rejects(access(new URL(`../${dir}/internal/knowledge/关于降转-2.md`, import.meta.url)));
    await assert.rejects(access(new URL(`../${dir}/关于降转-2.md`, import.meta.url)));
  }
  const dockerfile = await readFile(new URL('../../Dockerfile', import.meta.url), 'utf8');
  assert(dockerfile.includes('COPY --from=build /project/web/internal ./internal'));
});

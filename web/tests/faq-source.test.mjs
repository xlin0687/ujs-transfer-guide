// 资料问答的来源标签只允许官方文件；没有官方依据时不显示“依据”。
import test from 'node:test';
import assert from 'node:assert/strict';
import { faqItem } from '../src/ui.js';
import { faqs } from '../src/content.js';

test('资料问答显示官方依据，没有来源时不显示依据', () => {
  const official = faqItem({ q: '问题', a: '回答', source: '实施办法第七条' });
  assert.match(official, /官方依据：实施办法第七条/);
  const general = faqItem({ q: '问题', a: '回答' });
  assert.ok(!general.includes('官方依据'));
});

test('FAQ 数据不再保留非官方来源标签', () => {
  for (const faq of faqs) {
    if (faq.source) assert.match(faq.source, /实施办法|教务处|江苏大学|正式通知|培养方案/, `${faq.q}：${faq.source}`);
  }
});

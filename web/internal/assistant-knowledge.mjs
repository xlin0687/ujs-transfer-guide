import { readFile } from 'node:fs/promises';

// Server-only material: this directory is never copied to the public build.
const downgradeDocument = new URL('./knowledge/关于降转-2.md', import.meta.url);
const keywordGroups = [
  ['是否降级', ['降转', '降级', '学分差距', '跨学科', '提前修读']],
  ['主动申请', ['主动降级', '主动申请降级', '想降级', '没被安排降级', '跟不上']],
  ['升回', ['升回', '回原年级', '补上所差学分', '补齐学分']],
  ['尚未确定', ['转专业前选课', '结果还没出', '没出结果', '现专业选课']],
  ['已经转专业成功', ['转专业成功', '新班级', '转入后选课', '适用年级']],
  ['军训', ['军训', '课表没出', '课表未出', '第三轮', '第五周']],
  ['缺少的课程', ['补修', '补课', '提前自学', '提前买书', '网课', '重修班']],
  ['社团', ['社团', '学生组织', '青年志愿者', '留任', '退部']],
];

export function parseDowngradeKnowledge(markdown) {
  const sections = [];
  let parent = '', current = null;
  for (const line of markdown.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const heading = line.match(/^(#{2,3})\s+(\S.*?)\s*$/);
    if (heading) {
      if (current?.lines.some(line => line.trim())) sections.push(current);
      const title = heading[2].replace(/^(?:[一二三四五六七八九十]+、|\d+[.、])\s*/, '');
      if (heading[1] === '##') parent = title;
      current = { title: heading[1] === '###' ? `${parent}：${title}` : title, lines: [] };
    } else if (current) current.lines.push(line);
  }
  if (current?.lines.some(line => line.trim())) sections.push(current);
  return sections.map((section, index) => {
    const text = section.lines.join('\n').trim();
    return {
      id: `internal-downgrade-${index + 1}`,
      title: section.title,
      keywords: keywordGroups.filter(([key]) => section.title.includes(key)).flatMap(([, values]) => values),
      volatile: /2025年|2025 年/.test(text),
      body: [text],
    };
  });
}

export async function loadInternalKnowledge() {
  return parseDowngradeKnowledge(await readFile(downgradeDocument, 'utf8'));
}

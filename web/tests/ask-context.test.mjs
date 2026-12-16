// 模型上下文压缩的回归测试：保证发送给模型的资料可核对、规模可控。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compactPlan, buildAskContext, selectFaqs, sanitizeHistory, selectKnowledge, selectPlanContext } from '../src/ask-context.js';
import { faqs, policyUrl } from '../src/content.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const plan = JSON.parse(await readFile(path.join(root, 'public/data/plans/p-1e464a82da48.json'), 'utf8'));

test('compactPlan 压缩课程数量并说明省略情况', () => {
  const brief = compactPlan(plan, '目标专业完整培养方案有哪些课');
  assert.ok(brief.courses.length <= 45, `实际 ${brief.courses.length} 门`);
  assert.ok(brief.courseCount > brief.courses.length);
  assert.ok(brief.courseNote.includes('未列出'));
});

test('第一学年提问完整提供建议学期1、2的课程，不混入后续学期', () => {
  const expected = plan.courses.filter(c => c.kind === '课程' && [1, 2].includes(c.semester));
  assert.ok(expected.length > 0 && expected.length <= 45);
  for (const question of ['第一学年课程差异', '大一的课程', '前两学期学什么', '第1、2学期有什么课']) {
    const brief = compactPlan(plan, question);
    assert.equal(brief.courses.length, expected.length);
    for (const course of expected) {
      assert.ok(brief.courses.some(c => c.name === course.name && c.code === course.code && c.semester === course.semester));
    }
    assert.ok(brief.courses.every(c => [1, 2].includes(c.semester)));
    assert.equal(brief.courseCoverage.omitted, 0);
    assert.match(brief.courseNote, /已全部列出/);
    assert.match(brief.courseSemesterNote, /建议修读学期/);
  }
});

test('第一学年缺失学期与范围内截断分别说明，不把未知学期算作大一', () => {
  const sample = { courses: [
    {kind:'课程',name:'学期一',semester:1},
    {kind:'课程',name:'学期二',semester:'2'},
    {kind:'课程',name:'后续课程',semester:3},
    {kind:'课程',name:'学期未知',semester:null},
  ] };
  const brief = compactPlan(sample, '第一学年准备', { maxCourses: 1 });
  assert.equal(brief.courses.length, 1);
  assert.equal(brief.courseCoverage.total, 2);
  assert.equal(brief.courseCoverage.omitted, 1);
  assert.equal(brief.courseCoverage.unknownSemesterCount, 1);
  assert.match(brief.courseNote, /另有1门未列出/);
  assert.match(brief.courseNote, /1门课程学期未明确/);
});

test('同时比较大一与大二时不会只留下第一学年', () => {
  const sample={courses:[{kind:'课程',name:'大一基础',semester:1},{kind:'课程',name:'大二基础',semester:3}]};
  const brief=compactPlan(sample,'比较大一和大二的课程');
  assert.deepEqual(brief.courses.map(c=>c.name),['大一基础','大二基础']);
  assert.equal(brief.courseCoverage.semesters,null);
});

const selectionCatalog = {plans:[{id:'p-source'},{id:'p-target'},{id:'p-page'}]};
test('首页没有页面方案时按个人设置加载原专业及目标专业', () => {
  assert.deepEqual(selectPlanContext({planIds:[],profile:{myMajor:'p-source',targetMajor:'p-target'},catalog:selectionCatalog}),[
    {id:'p-source',role:'原专业 / 当前查看的专业'},
    {id:'p-target',role:'目标专业'},
  ]);
});

test('页面方案优先，过滤非法和重复ID后最多提供两份', () => {
  const selected=selectPlanContext({
    planIds:['../secret','p-page','p-page',{},'p-target','p-source'],
    profile:{myMajor:'p-source',targetMajor:'p-target'},catalog:selectionCatalog,
  });
  assert.deepEqual(selected.map(p=>p.id),['p-page','p-target']);
});

test('只设置目标专业时仍将该方案标为目标，不推断收藏专业为原专业', () => {
  const selected=selectPlanContext({profile:{targetMajor:'p-target',favorites:['p-source']},catalog:selectionCatalog});
  assert.deepEqual(selected,[{id:'p-target',role:'目标专业'}]);
  const {context}=buildAskContext({question:'大一课程',plans:[plan],planRoles:selected.map(p=>p.role)});
  assert.equal(JSON.parse(context.split('\n').at(-1))[0].role,'目标专业');
  assert.deepEqual(selectPlanContext({profile:{favorites:['p-source'],myMajor:'../secret'},catalog:selectionCatalog}),[]);
});

test('问题点名的课程优先进入上下文', () => {
  const courses = plan.courses.filter(c => c.kind === '课程');
  const target = courses[courses.length - 1];
  const brief = compactPlan(plan, `请解释${target.name}这门课`, { maxCourses: 8 });
  assert.ok(brief.courses.some(c => c.name === target.name));
});

test('学分构成原样保留，模型不重算', () => {
  const brief = compactPlan(plan, '毕业学分是多少');
  assert.equal(brief.creditSummary.total, plan.creditSummary.total);
  assert.equal(brief.creditSummary.required, plan.creditSummary.required);
  assert.equal(brief.creditSummary.byCategory.length, plan.creditSummary.rows.length);
});

test('选修组只保留要求摘要，不携带内部成员映射', () => {
  const brief = compactPlan(plan, '选修要修多少学分');
  assert.ok(brief.groups.length <= 8);
  assert.equal(brief.groups[0]?.memberIds, undefined);
});

test('排名相关问题命中资格与志愿问答', () => {
  const picked = selectFaqs(faqs, '全年排名没公布，我现在能准备什么？');
  assert.ok(picked.some(faq => faq.category === '资格与志愿'));
});

test('没有培养计划时仍返回资料问答上下文', () => {
  const { context, sources, stats } = buildAskContext({ question: '转专业有哪些申请类型', faqs, policyUrl, plans: [] });
  assert.ok(context.includes('资料问答'));
  assert.equal(stats.plans, 0);
  assert.equal(sources[0].url, policyUrl);
});

test('两份培养计划的上下文规模仍可发送', () => {
  const { context, stats } = buildAskContext({ question: '这两份计划第一学年课程有什么差异', faqs, policyUrl, plans: [plan, plan] });
  assert.equal(stats.plans, 2);
  assert.ok(context.length < 24000, `上下文 ${context.length} 字符`);
});

test('计划按原专业与目标专业标注顺序', () => {
  const { context } = buildAskContext({ question: '两份计划的差距', faqs, policyUrl, plans: [plan, plan] });
  const briefs = JSON.parse(context.split('\n')[1]);
  assert.equal(briefs[0].role, '原专业 / 当前查看的专业');
  assert.equal(briefs[1].role, '目标专业');
});

const catalog = {
  plans: [{ id: 'p-demo', name: '财务管理', track: '普通培养', college: '财经学院', version: '2024版', credits: 160, courseCount: 88 }],
};

test('收藏、我的专业与阶段进入上下文', () => {
  const { context, stats } = buildAskContext({
    question: '我收藏的专业怎么样',
    faqs,
    policyUrl,
    plans: [],
    catalog,
    profile: {
      myMajor: 'p-demo',
      favorites: ['p-demo'],
      comparisons: [{ title: '财务管理 → 计算机科学与技术', date: '2026-10-19' }],
      stage: '决策 · 准备',
      completedCount: 3,
      passed: ['R0001'],
    },
  });
  assert.equal(stats.hasProfile, true);
  assert.ok(context.includes('财务管理'));
  assert.ok(context.includes('决策 · 准备'));
  assert.ok(context.includes('completedTasks'));
  assert.ok(!context.includes('passed'), '不应携带已通过课程字段');
});

test('空个人记录不产生额外上下文', () => {
  const { stats } = buildAskContext({ question: '学分', faqs, policyUrl, plans: [], profile: {}, catalog });
  assert.equal(stats.hasProfile, false);
});

test('仅设置目标专业也会进入助手上下文', () => {
  const { context, stats } = buildAskContext({ question: '目标专业怎么准备', faqs, policyUrl, plans: [], profile: { targetMajor: 'p-demo' }, catalog });
  assert.equal(stats.hasProfile, true);
  assert.match(context, /"targetMajor":\{"name":"财务管理"/);
});

test('收藏数量上限为 12 项', () => {
  const favorites = Array.from({ length: 30 }, (_, i) => `p-${i}`);
  const { context } = buildAskContext({ question: '收藏', faqs, policyUrl, plans: [], catalog, profile: { favorites } });
  const line = context.split('\n')[1];
  const brief = JSON.parse(line.slice(line.indexOf('{')));
  assert.equal(brief.favorites.length, 12);
});

test('对话历史只保留最近六条并截断超长内容', () => {
  const raw = Array.from({ length: 10 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `第${i}条` }));
  raw.push({ role: 'system', content: 'x'.repeat(5000) });
  const turns = sanitizeHistory(raw);
  assert.equal(turns.length, 6);
  assert.ok(turns.every(turn => turn.role === 'user' || turn.role === 'assistant'));
  assert.ok(turns.at(-1).content.length <= 900);
});

test('非法历史输入被安全丢弃', () => {
  assert.deepEqual(sanitizeHistory(null), []);
  assert.deepEqual(sanitizeHistory('abc'), []);
  assert.deepEqual(sanitizeHistory([{ role: 'user' }, 'x', { role: 'user', content: '   ' }]), []);
});

test('选课知识库按问题命中相关条目', () => {
  assert.ok(selectKnowledge('转专业后英语和体育怎么选').some(item => item.id === 'english-pe'));
  assert.ok(selectKnowledge('课程满了怎么办').some(item => item.id === 'capacity-round-three'));
  assert.ok(selectKnowledge('高数A能替高数B吗').some(item => item.id === 'replacement-rules'));
  assert.ok(selectKnowledge('大一课程什么时候能选').some(item => item.id === 'freshman-courses-timing'));
});

test('与转专业无关的问题不注入知识库', () => {
  assert.deepEqual(selectKnowledge('今天南京天气怎么样'), []);
});

test('知识库条目进入上下文并带上当年情况标记', () => {
  const { context, stats } = buildAskContext({ question: '转专业一共多少人，我该怎么补课？', faqs, policyUrl, plans: [] });
  assert.ok(stats.knowledge >= 1);
  assert.ok(context.includes('内部操作经验'));
  assert.ok(context.includes('volatile'));
});

test('上下文不携带非官方来源标签', () => {
  const { context, stats } = buildAskContext({ question: '转专业之后英语和体育怎么选？高数A能替高数B吗？', faqs, policyUrl, plans: [] });
  assert.ok(stats.knowledge >= 1);
  assert.ok(context.includes('不是官方文件'));
  assert.ok(!/直播|会议记录|用户手册|学习规划建议|2026年选课咨询整理/.test(context));
});

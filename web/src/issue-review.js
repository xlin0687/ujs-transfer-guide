import { calculateCreditSummary } from './credit-summary.js';

// Reviewed against the supplied PDFs on 2026-10-19. Match the original
// description as well as the plan so changed data cannot inherit an old review.
const verified = new Map([
  ['临床医学', [
    ['课程表『通识教育』非方向必修课程学分求和42.0，学分学时分配表该类别必修学分45；两表口径或原文数值存在差异', [2, 5], '原文汇总表必修理论 42＋实践 3＝45 学分；课程明细必修小计为 42 学分。'],
    ['课程表『学科专业基础』非方向必修课程学分求和52.5，学分学时分配表该类别必修学分58；两表口径或原文数值存在差异', [2, 6], '原文汇总表必修理论 47＋实践 11＝58 学分；课程明细必修小计为 52.5 学分。'],
    ['课程表『实验实践环节』非方向必修课程学分求和33.5，学分学时分配表该类别必修学分60；两表口径或原文数值存在差异', [2, 8], '原文汇总表写 60 学分；课程明细小计写 33.5 学分。两处原文存在差异。'],
  ]],
  ['计算机科学与技术（拔尖计划）', [
    ['课程表『通识教育』非方向必修课程学分求和44.0，学分学时分配表该类别必修学分55；两表口径或原文数值存在差异', [2, 3], '原文汇总表必修为 55 学分；课程明细必修小计为 44 学分。'],
    ['课程表『学科专业基础』非方向必修课程学分求和49.0，学分学时分配表该类别必修学分38.0；两表口径或原文数值存在差异', [2, 4], '原文汇总表必修理论 31.5＋实践 6.5＝38 学分；课程明细必修小计为 49 学分。'],
    ['课程表『实验实践环节』非方向必修课程学分求和37.0，学分学时分配表该类别必修学分30；两表口径或原文数值存在差异', [2, 5], '原文汇总表必修为 30 学分；课程明细必修小计为 37 学分。'],
  ]],
  ['能源与动力工程（吴仲华班）', [
    ['合计行之后的课程块未标注课程类别（原文如此），自『航空航天基础与前沿』起该块课程类别填 null', [4], '原文从“航空航天基础与前沿”开始的课程块，课程类别栏为空；页面保留为“未注明”。'],
    ['代码02661048对应2条记录（R0083, R0087），引用需用记录ID区分', [5], '原文将代码 02661048 同时用于“叶轮机械原理课程设计”和“能源与动力实验过程实践”；已分别保留。'],
    ['课程表『实验实践环节』非方向必修课程学分求和38.5，学分学时分配表该类别必修学分4.3；两表口径或原文数值存在差异', [2, 5], '原文汇总表必修理论 0.5＋实践 3.8＝4.3 学分；课程明细必修小计为 38.5 学分。原文实践占比又写 22.35%，尚无正式更正，保留两处原值。'],
  ]],
]);

const impacts = {
  ignored: '',
  resolved: '已按课程明细重新核算，分配表的差异数值不参与计算。',
  calculation: '对应选修模块暂不计算完成情况或剩余学分；课程仍可查询和逐门比较。',
  difference: '课程比较采用课程明细中的学分，不用汇总表覆盖课程明细；毕业学分认定需由学院确认。',
  source: '保留原文信息，具体课程对应关系需结合名称、学分和学时确认。',
  pending: '此记录尚未核实，请结合原文确认适用范围。',
};

export function reviewIssue(plan, issue) {
  const raw = typeof issue === 'string' ? {描述: issue} : issue;
  const type = raw['类型'] || '原文记录';
  const description = raw['描述'] || '';
  if(type==='课程代码缺失')return {kind:'ignored',type,description,status:'已忽略',
    detail:'缺失课程代码留空，不作为问题提示。',impact:'保留课程，不编造课程代码。',
    pages:[],planName:plan.name||'',url:'',originalStatus:raw['状态']||'原文如此'};
  const match = (verified.get(plan.name) || []).find(([text]) => text === description);
  const resolution=(plan.ruleResolutions || []).find(r=>r.type===type&&r.description===description);
  if(resolution)return {kind:resolution.kind,type:resolution.kind==='ignored'?type:'选修规则说明',originalType:type,description,status:resolution.kind==='ignored'?'已忽略':'已按确认规则处理',
    detail:resolution.detail,impact:resolution.impact,pages:[],planName:plan.name,url:plan.localPdf||plan.attachment||plan.official||'',
    resolution:'user-confirmed',confirmedAt:resolution.date,originalStatus:raw['状态']||'待核对'};
  const discrepancyCategory = description.match(/课程表『([^』]+)』/)?.[1];
  const computed = /分配表与课程表/.test(type)
    ? calculateCreditSummary(plan).rows.find(r => r.category === discrepancyCategory) : null;
  if (computed && computed.required !== null) {
    const allocation = description.match(/该类别必修学分([\d.]+)/)?.[1];
    const value = Number(allocation);
    return {kind:'resolved', type:'课程明细核算结果', description,
      status:'已按课程明细核算', detail:`${discrepancyCategory}必修课程逐门合计 ${computed.required} 学分${Number.isFinite(value)?`；分配表的 ${value} 学分不用于网站统计` : ''}。`,
      impact:impacts.resolved, pages:computed.requiredPages, planName:plan.name || '',
      url:plan.localPdf || plan.attachment || plan.official || '', verifiedAt:match?'2026-10-19':null,
      calculatedAt:'2026-10-19', resolution:'course-details', computedCredits:computed.required,
      allocationCredits:Number.isFinite(value)?value:null, originalStatus:raw['状态'] || '待核对'};
  }
  const kind = /容量小于|选修组要求/.test(type) ? 'calculation'
    : /分配表与课程表/.test(type) ? 'difference'
    : raw['状态'] === '原文如此' || (match && /代码重复/.test(type)) ? 'source' : 'pending';
  const status = match ? (kind === 'difference' ? '已核实原文差异' : '已核实原文情况')
    : kind === 'source' ? '原文说明'
    : kind === 'difference' ? '表间数值待确认' : '待确认';
  let pages = match?.[1] || [];
  if (!pages.length) {
    pages = [...new Set([...String(raw['页码'] || '').matchAll(/(?:PDF第|、)(\d+)/g)].map(m => Number(m[1])))];
  }
  // A discrepancy references both the allocation table and the detailed table.
  if (kind === 'difference') {
    const category = description.match(/课程表『([^』]+)』/)?.[1];
    const subtotals = plan.summary?.['课程表小计/合计'] || [];
    pages = [...new Set([...pages, ...subtotals.filter(s => s['所属类别'] === category && s['所属性质'] === '必修' && s['行类型'] === '小计').map(s => s['pdf页码'])])].filter(Number.isInteger);
  }
  let impact = impacts[kind];
  if (/代码缺失/.test(type)) impact = '该课程可查阅；缺少代码时不会自动认定为直接对应，需人工确认。';
  if (/代码重复/.test(type)) impact = '同代码课程分别保留，只有名称、学分和学时等要求也一致时才预估对应，避免混认。';
  if (/类别未标注/.test(type)) impact = '课程可在“未注明”类别查阅；该课程块的选修要求需单独确认。';
  return {kind, type, description, status, detail: match?.[2] || description, impact, pages,
    verifiedAt: match ? '2026-10-19' : null, planName: plan.name || '', url: plan.localPdf || plan.attachment || plan.official || '', originalStatus: raw['状态'] || '待核对'};
}

export const reviewIssues = plan => (plan.issues || []).map(issue => reviewIssue(plan, issue));
export function reviewSummary(plan) {
  const notes = reviewIssues(plan);
  const counts = Object.fromEntries(Object.keys(impacts).map(kind => [kind, notes.filter(n => n.kind === kind).length]));
  const label = counts.calculation ? '选修要求需确认' : counts.difference ? '含表间数值差异' : counts.pending ? '有待确认的原文记录' : counts.source ? '有原文说明' : '';
  const message = [
    counts.calculation ? '部分选修要求尚未明确，对应模块暂不计算完成情况。' : '',
    counts.difference ? '课程比较采用课程明细，汇总表中的数值差异另列说明。' : '',
    counts.pending ? '部分原文记录尚待确认，使用影响已分别列出。' : '',
    !counts.calculation && !counts.difference && !counts.pending && counts.source ? '原文缺失或重复的信息已分别保留，使用方式见课程说明。' : '',
    !counts.calculation && !counts.difference && !counts.pending && !counts.source && counts.resolved ? '学分已按课程明细及选修要求重新核算。' : '',
  ].filter(Boolean).join(' ');
  return {...counts, label, message};
}

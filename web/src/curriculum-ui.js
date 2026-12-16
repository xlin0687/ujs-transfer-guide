import { esc, num, icon, pdfPageLink } from './ui.js';
import { groupMembers, directionChoices, inDirection, electiveChoiceGroup, electiveChoiceLabel } from './curriculum.js';
import { reviewIssue } from './issue-review.js';

const moduleLabel = value => !value || value.startsWith('None') ? '课程类别待确认 · 选修' : value;
const groupLabel = group => group.displayName || moduleLabel(group['所属模块']);
export function issueDetails(issues) {
  const notes = issues.map(x => x.kind && x.impact ? x : {...reviewIssue({}, x), sourceText: x['页码'] || ''});
  const sections = [['calculation','需要确认的选修要求'],['difference','汇总表与课程明细的差异'],['source','原文信息说明'],['pending','尚待确认的原文记录'],['resolved','按课程明细核算的结果']];
  return `<div class="issue-list">${sections.map(([kind,title]) => {
    const rows = notes.filter(n => n.kind === kind);
    return rows.length ? `<section class="issue-section"><h3>${title}</h3>${rows.map(n=>`<article data-review-kind="${n.kind}"><strong>${esc(n.type)}</strong><span class="tag">${esc(n.status)}</span>${n.planName?`<small>${esc(n.planName)}</small>`:''}<p>${esc(n.detail)}</p><p class="issue-impact">使用影响：${esc(n.impact)}</p><small>${n.calculatedAt?`核算日期：${esc(n.calculatedAt)} · `:n.verifiedAt?`核实日期：${esc(n.verifiedAt)} · `:''}${n.pages.length?n.pages.map(page=>pdfPageLink(n.url,page)).join(' · '):esc(n.sourceText||'')}</small></article>`).join('')}</section>` : '';
  }).join('')}</div>`;
}
export function creditSummaryContent(summary) {
  const cell = n => n === null ? '要求未明确' : num(n);
  return `<p>必修按课程逐门相加；选修按课程明细表规定的修读学分计入，备选课程池不全部相加。</p>${summary.equalDirectionTotals?'<p>各方向的必修学分相同，按任一方向计算；修读时仍须满足同方向要求。</p>':''}<div class="table-wrap"><table class="credit-summary-table"><thead><tr><th>课程类别</th><th>必修学分</th><th>选修要求</th><th>合计</th></tr></thead><tbody>${summary.rows.map(r=>`<tr><td>${esc(r.category)}</td><td>${cell(r.required)}</td><td>${cell(r.elective)}</td><td>${cell(r.total)}</td></tr>`).join('')}<tr><td><strong>总计</strong></td><td>${cell(summary.required)}</td><td>${cell(summary.elective)}</td><td><strong>${cell(summary.total)}</strong></td></tr></tbody></table></div>`;
}
export function directionSelect(plan, id, selected) {
  const choices = directionChoices(plan);
  return choices.length ? `<label class="direction-choice">${id.startsWith('source')?'原专业':'目标专业'}方向<select id="${id}"><option value="">未选择方向 · 先比较共同课程</option>${choices.map(d=>`<option value="${esc(d.name)}" ${selected===d.name?'selected':''}>${esc(d.name)}</option>`).join('')}</select><small>专业必修与实践选修按同一方向计算</small></label>` : '';
}
export function directionOverview(plan) {
  const choices = directionChoices(plan);
  return choices.length ? `<section class="direction-overview"><h2>方向课程说明</h2><p>${esc(choices[0].constraint)}</p><p class="muted">下表保留全部方向便于查阅。比较课程时请选择一个方向，不把所有方向必修课相加。</p><div class="direction-chips">${choices.map(d=>`<span class="tag">${esc(d.name)}</span>`).join('')}</div></section>` : '';
}
export function groupRequirements(plan, progress = null, direction = null) {
  function render(g,p) {
    if(g.choice){
      const branches=g.choice.groupIds.map(id=>{const branch=plan.groups.find(g=>g['组编号']===id);const outcome=p?.alternatives?.find(r=>r.group['组编号']===id);return render(branch,outcome);}).join('');
      return `<details class="faq-item curriculum-group elective-choice" data-group="${esc(g['组编号'])}"><summary><span>${esc(groupLabel(g))} · ${esc(electiveChoiceLabel(g.choice))} · ${num(g['最低学分'])} 学分</span>${icon('down',17)}</summary><div><p>${esc(g['完整选择规则'])}</p>${p?`<p class="group-progress">${p.simple?`单组最高对应 ${num(p.satisfied)} / ${num(g['最低学分'])} 学分；尚差 ${num(p.remaining)} 学分。`:`暂不自动计算：${esc(p.reason)}`}</p>`:''}${branches}</div></details>`;
    }
    const members = groupMembers(plan,g).filter(c=>direction===null || inDirection(plan,c,direction));
    const children = g.children || [];
    return `<details class="faq-item curriculum-group" data-group="${esc(g['组编号'])}"><summary><span>${esc(groupLabel(g))}${g.requiredModule?' · 必选':''} · ${esc(g.label||g['组编号'])}${g.optional?' · 无最低学分要求':typeof g['最低学分']==='number'?` · 至少 ${num(g['最低学分'])} 学分`:''}</span>${icon('down',17)}</summary><div><p>${esc(g['完整选择规则'] || '最低要求未注明，需结合原文确认')}</p>${p?`<p class="group-progress ${p.complete?'complete':''}">${p.optional?'无最低学分要求，不计入选修完成情况或学分差额。':p.simple?`当前范围预估对应 ${num(p.satisfied)} / ${num(g['最低学分'])} 学分；组总量尚差 ${num(p.remaining)} 学分${p.children.length?'，还需逐项满足下列子要求':''}。`:`暂不自动计算：${esc(p.reason)}`}</p>`:''}${children.length?`<div class="child-requirements"><p class="muted">子要求包含在本组总学分内，不额外相加。</p>${children.map((s,i)=>{const cp=p?.children[i];const names=plan.courses.filter(c=>s.memberIds.includes(c.id)).map(c=>c.name);return `<div class="child-requirement"><strong>${esc(s['规则文字'] || '子模块要求待确认')}</strong>${cp?.remaining!=null?`<span>对应 ${num(cp.satisfied)} / ${num(s['最低学分'])} 学分 · 尚差 ${num(cp.remaining)}</span>`:''}<p>${esc(names.join('、'))}</p><small>PDF 第 ${esc((s['来源页码']||[]).join('、'))} 页</small></div>`;}).join('')}</div>`:''}<p class="muted">${members.some(c=>c.kind!=='课程')?'以下包含类别要求，需要通过具体课程满足。':'下列为课程池，可按组选修规则选择；课程池学分不能直接相加当作毕业要求。'}</p><ul class="group-members">${members.map(c=>`<li><span>${esc(c.name)}${c.direction?` <small>${esc(c.direction)}</small>`:''}</span><span>${num(c.credits)} 学分</span></li>`).join('')}</ul><p class="muted">来源：PDF 第 ${esc((g.pages||g['跨页']||g['来源页码']||[]).join('、'))} 页</p></div></details>`;
  }
  return plan.groups.map(g=>{
    const choice=(plan.electiveChoices||[]).find(c=>c.groupIds.includes(g['组编号']));
    if(choice&&choice.groupIds[0]!==g['组编号'])return '';
    const visible=choice?electiveChoiceGroup(plan,choice):g;
    return render(visible,progress?.find(p=>p.group['组编号']===visible['组编号']));
  }).join('');
}
export function electiveReport(progress) {
  const report = p=>({id:p.group['组编号'],module:p.group.label || groupLabel(p.group),requiredModule:!!p.group.requiredModule,rule:p.group['完整选择规则'],minimum:p.group['最低学分'],pages:p.group.pages,optional:!!p.optional,automatic:p.simple,satisfied:p.satisfied,remaining:p.remaining,complete:p.complete,reason:p.reason,children:p.children.map(s=>({rule:s['规则文字'],minimum:s['最低学分'],memberIds:s.memberIds,pages:s['来源页码'],satisfied:s.satisfied,remaining:s.remaining})),...(p.alternatives?{selection:'one-of',selectionLabel:electiveChoiceLabel(p.group.choice),alternatives:p.alternatives.map(report)}:{})});
  return progress.map(report);
}
export function printElectives(groups = []) {
  const render=g=>`<section><h3>${esc(g.module)} · ${esc(g.id)}${g.selection==='one-of'?' · '+esc(g.selectionLabel||'两组二选一'):''}${g.requiredModule?' · 必选':''}</h3><p>${esc(g.rule||'要求未明确')}</p><p>${g.optional?'无最低学分要求，不计入选修完成情况或学分差额。':g.automatic?`${g.selection==='one-of'?'单组最高':'预估'}对应 ${num(g.satisfied)} / ${num(g.minimum)} 学分，尚差 ${num(g.remaining)} 学分`:`暂不自动计算：${esc(g.reason)}`}</p>${g.children.map(s=>`<p>${esc(s.rule)}${s.remaining!=null?`：对应 ${num(s.satisfied)} / ${num(s.minimum)}，尚差 ${num(s.remaining)} 学分`:''}</p>`).join('')}${(g.alternatives||[]).map(render).join('')}</section>`;
  return `<h2>完整计划选修要求</h2><p>父组总学分与子要求同时满足；子要求包含在总量内。互选组只需完成其中一组。</p>${groups.map(render).join('')}`;
}

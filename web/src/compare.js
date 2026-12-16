import { directionChoices, inDirection, groupMembers, groupReviewReason, electiveChoiceGroup } from './curriculum.js';
import { esc } from './ui.js';
import { singleCourseReplacement, combinedCourseReplacement, foundationalCourse } from './foundational-replacements.js';

// 课程对比的两个页签：专业课程对比、个人已修课程对比。
export function compareTabs(values, mode = 'planned') {
  return `<nav class="tabs compare-tabs" aria-label="课程对比工具">${[['planned', '专业课程对比'], ['personal', '个人已修课程对比']].map(([value, label]) => {
    const params = new URLSearchParams(values);
    params.set('mode', value);
    return `<a href="#/compare?${esc(params.toString())}" data-mode="${value}" class="${mode === value ? 'active' : ''}" ${mode === value ? 'aria-current="page"' : ''}>${label}</a>`;
  }).join('')}</nav>`;
}

export const actualCourses = plan => plan.courses.filter(c => c.kind === '课程');
export const creditsOf = rows => Math.round(rows.reduce((sum, c) => sum + (typeof c.credits === 'number' ? c.credits : 0), 0) * 100) / 100;
export function semesterNumber(value) {
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) return Number(value);
  return null;
}
export function withinScope(c, scope) {
  if (scope === 'all') return true;
  const term = semesterNumber(c.semester);
  return term !== null && term <= Number(scope);
}
function compatible(a, b) {
  if (typeof a.credits !== 'number' || typeof b.credits !== 'number' || a.credits !== b.credits) return false;
  // Missing hours are unknown, never zero; practical weeks need their own comparison.
  if (a.weeks != null || b.weeks != null) return a.weeks != null && b.weeks != null && a.weeks === b.weeks && ((a.hours == null && b.hours == null) || (typeof a.hours === 'number' && a.hours === b.hours));
  return typeof a.hours === 'number' && typeof b.hours === 'number' && a.hours === b.hours;
}
export function comparePlans(source, target, { scope = '2', passedIds = null, extras = [], sourceDirection = '', targetDirection = '' } = {}) {
  const planned = passedIds === null;
  const available = [...actualCourses(source).filter(c => inDirection(source,c,sourceDirection) && (planned ? withinScope(c, scope) : passedIds.includes(c.id))), ...extras];
  const wanted = actualCourses(target).filter(c => withinScope(c, scope) && inDirection(target,c,targetDirection));
  const used = new Set();
  // Reserve all direct correspondences before assigning substitutions. A
  // substitute cannot consume the source needed by a later direct match.
  const rows = wanted.map(course => {
    const codeMatch = course.code ? available.find(c => c.code === course.code && c.name === course.name && !used.has(c.id) && compatible(c, course)) : null;
    if (codeMatch) {
      used.add(codeMatch.id);
      return { course, source: codeMatch, status: 'matched', reason: '同代码，且学分与学时要求一致；正式认定仍需学校审核' };
    }
    return {course};
  });
  const unresolved=rows.filter(row=>!row.status);
  const candidates=new Map(unresolved.map(row=>[row,available.filter(c=>!used.has(c.id)).flatMap(source=>{
    const rule=singleCourseReplacement(source,row.course);
    return rule?[{source,...rule}]:[];
  }).sort((a,b)=>a.sourceTier-b.sourceTier||Math.abs(a.source.credits-row.course.credits)-Math.abs(b.source.credits-row.course.credits))]));
  const owners=new Map(),assignments=new Map();
  function assign(row,seen=new Set()) {
    for(const candidate of candidates.get(row)){
      if(seen.has(candidate.source.id))continue;
      seen.add(candidate.source.id);
      const owner=owners.get(candidate.source.id);
      if(!owner||assign(owner,seen)){
        owners.set(candidate.source.id,row);
        assignments.set(row,candidate);
        return true;
      }
    }
    return false;
  }
  // Required and constrained targets get first choice. Augmenting assignments
  // keep the result independent of the order of the source/target course lists.
  const priority=[...unresolved].sort((a,b)=>(b.course.nature==='必修')-(a.course.nature==='必修')||candidates.get(a).length-candidates.get(b).length||(foundationalCourse(b.course)?.tier||0)-(foundationalCourse(a.course)?.tier||0));
  priority.forEach(row=>assign(row));
  for(const [row,candidate] of assignments){
    used.add(candidate.source.id);
    Object.assign(row,{source:candidate.source,sources:[candidate.source],status:'replaceable',reason:candidate.reason,replacementRule:candidate.ruleId});
  }
  for(const row of priority.filter(row=>!row.status)){
    const combined=combinedCourseReplacement(available,row.course,used);
    if(combined){
      combined.sources.forEach(c=>used.add(c.id));
      Object.assign(row,{source:combined.sources[0],sources:combined.sources,status:'replaceable',reason:combined.reason,replacementRule:combined.ruleId});
    }
  }
  for(const row of unresolved.filter(row=>!row.status)){
    const course=row.course;
    const candidate=available.find(c=>!used.has(c.id)&&((course.code&&c.code===course.code)||c.name===course.name));
    Object.assign(row,{source:candidate||null,status:candidate?'pending':'missing',reason:candidate?'代码或名称有关联，但要求存在差异或信息不足，需确认':'所选原计划或已修记录中没有直接对应课程'});
  }
  const required = rows.filter(r => r.course.nature === '必修');
  return { rows, matched: rows.filter(r => r.status === 'matched'), replaceable:rows.filter(r=>r.status==='replaceable'), missing: rows.filter(r => r.status === 'missing'), pending: rows.filter(r => r.status === 'pending'), extra: available.filter(c => !used.has(c.id)), replaceableRequiredCredits:creditsOf(required.filter(r=>r.status==='replaceable').map(r=>r.course)), missingRequiredCredits: creditsOf(required.filter(r => !['matched','replaceable'].includes(r.status)).map(r => r.course)), unknownTerm: actualCourses(target).filter(c => semesterNumber(c.semester) === null && inDirection(target,c,targetDirection)), deferredDirection:actualCourses(target).filter(c => withinScope(c,scope) && !inDirection(target,c,targetDirection)), planned, scope, sourceDirection, targetDirection };
}

export function electiveProgress(target, comparison) {
  const matchedIds = new Set([...comparison.matched,...(comparison.replaceable||[])].map(r => r.course.id));
  const allocated = new Set();
  const progress = target.groups.map(g => {
    const members = groupMembers(target,g).filter(c => inDirection(target,c,comparison.targetDirection));
    const children = g.children || [];
    if(g.optional)return {group:g,optional:true,simple:false,reason:'无最低学分要求，不计入选修完成情况或学分差额。',satisfied:null,remaining:null,children:[],complete:null};
    let reason = groupReviewReason(target,g);
    if (!reason && g['同方向约束'] && directionChoices(target).length && !comparison.targetDirection && groupMembers(target,g).some(c => c.direction)) reason = '先选择目标专业方向，再核对该方向选修要求。';
    if (!reason && (g['方向子组'] || g['需选门数'] || (!children.length && /每|各|模块|方向|其中/.test(g['完整选择规则'] || '')))) reason = '该组有方向、门数或模块约束，按原文单独核对。';
    if (!reason && (!members.length || members.some(c => c.kind !== '课程'))) reason = '类别学分要求需结合实际所修课程单独核对。';
    if (!reason && (typeof g['最低学分'] !== 'number' || members.some(c => typeof c.credits !== 'number') || children.some(s => typeof s['最低学分'] !== 'number'))) reason = '最低要求或课程学分未明确，暂不自动计算。';
    if (!reason && creditsOf(members) < g['最低学分']) reason = '当前课程池不足以满足组要求，需核对原文。';
    const simple = !reason;
    const candidates = members.filter(c => matchedIds.has(c.id) && !allocated.has(c.id));
    const satisfied = Math.min(g['最低学分'] || 0, creditsOf(candidates));
    const childProgress = children.map(s => {
      const value = Math.min(s['最低学分'] || 0, creditsOf(candidates.filter(c => s.memberIds.includes(c.id))));
      return { ...s, satisfied:simple ? value : null, remaining:simple ? Math.max(0,s['最低学分']-value) : null };
    });
    if (simple) candidates.forEach(c => allocated.add(c.id));
    const remaining = simple ? Math.max(0,Math.round((g['最低学分']-satisfied)*100)/100) : null;
    return { group:g, simple, reason, satisfied:simple?satisfied:null, remaining, children:childProgress, complete:simple && remaining===0 && childProgress.every(s=>s.remaining===0) };
  });
  const choices=target.electiveChoices || [];
  return progress.flatMap(p=>{
    const choice=choices.find(c=>c.groupIds.includes(p.group['组编号']));
    if(!choice)return [p];
    if(choice.groupIds[0]!==p.group['组编号'])return [];
    const alternatives=choice.groupIds.map(id=>progress.find(r=>r.group['组编号']===id));
    // A verified, completed branch is sufficient for a one-of requirement,
    // even if an unselected branch still has incomplete source information.
    const complete=alternatives.some(r=>r.simple&&r.complete);
    const simple=complete||alternatives.every(r=>r.simple);
    const satisfied=simple?Math.max(...alternatives.filter(r=>r.simple).map(r=>r.satisfied)):null;
    return [{group:electiveChoiceGroup(target,choice),alternatives,simple,
      satisfied,remaining:simple?Math.max(0,choice.minimum-satisfied):null,children:[],
      reason:simple?'':alternatives.find(r=>!r.simple).reason,
      complete}];
  });
}

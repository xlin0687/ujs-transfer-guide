export const groupMembers = (plan, g) => {
  const ids = g.memberIds || (g['成员记录ID'] ? plan.courses.filter(c => g['成员记录ID'].includes(c.recordId)).map(c => c.id) : null);
  return ids ? plan.courses.filter(c => ids.includes(c.id)) : plan.courses.filter(c => (g['包含课程'] || []).includes(c.code));
};

// A named course block is not automatically a mutually exclusive direction.
export function directionChoices(plan) {
  return (plan.directions || []).filter(g => g.constraint && /同一方向/.test(g.constraint) &&
    plan.courses.some(c => g.memberIds.includes(c.id) && c.nature === '必修'));
}
export function inDirection(plan, course, selected) {
  const choices = directionChoices(plan);
  const owner = choices.find(g => g.memberIds.includes(course.id));
  return !owner || owner.name === selected;
}
export function migratePassedIds(plan, ids = []) {
  const aliases = new Map(plan.courses.flatMap(c => [c.id, ...(c.legacyIds || [])].map(id => [id, c.id])));
  return [...new Set(ids.map(id => aliases.get(id)).filter(Boolean))];
}

export function groupReviewReason(plan, group) {
  const gid = group['组编号'];
  for (const issue of plan.issues || []) {
    if ((plan.ruleResolutions || []).some(r=>r.type===issue['类型']&&r.description===issue['描述'])) continue;
    const type = issue['类型'] || '';
    const desc = issue['描述'] || '';
    const exactGroup = new RegExp(`组${gid}(?![0-9])`).test(desc);
    const module = group['所属模块'];
    if (/容量|要求未标注/.test(type) && exactGroup) return desc;
    if (/选修组要求与小计/.test(type) && desc.includes(`『${module}』`)) return desc;
    if (/类别未标注/.test(type) && /None|未注明/.test(module || '')) return '该课程块类别未注明，请核对原方案。';
  }
  return '';
}

export function electiveChoiceGroup(plan, choice) {
  const branches=choice.groupIds.map(id=>plan.groups.find(g=>g['组编号']===id));
  return {'组编号':choice.id,'所属模块':branches[0]['所属模块'],'最低学分':choice.minimum,
    '完整选择规则':choice.rule,memberIds:[...new Set(branches.flatMap(g=>g.memberIds))],
    pages:[...new Set(branches.flatMap(g=>g.pages||[]))],children:[],choice};
}

export const electiveChoiceLabel = choice => choice.label || (choice.groupIds.length === 2 ? '两组二选一' : `${choice.groupIds.length}组选一`);

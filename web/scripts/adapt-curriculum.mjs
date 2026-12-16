// Adapt the supplied JSON without rewriting its source values or issue records.
export function adaptCurriculum(d, id, previous = null) {
  const recordIds = new Set();
  const courses = d.courses.map((c, i) => {
    const recordId = c['记录ID'] || `legacy-${i}`;
    if (recordIds.has(recordId)) throw new Error(`${id}: duplicate record ID ${recordId}`);
    recordIds.add(recordId);
    const courseId = `${id}-${recordId}`;
    const old = previous?.courses?.[i];
    const same = old && old.code === c['课程代码'] && old.name === c['课程名称'] && old.credits === c['学分'];
    return {
      id: courseId, recordId, legacyIds: same ? [...new Set([old.id, ...(old.legacyIds || [])])].filter(x => x !== courseId) : [],
      kind:c['记录类型'], code:c['课程代码'], name:c['课程名称'], category:c['课程类别'], nature:c['必修/选修'],
      credits:c['学分'], hours:c['总学时'], lecture:c['授课学时'], experiment:c['实验学时'], computer:c['上机学时'],
      practice:c['实践学时'], weeks:c['实践周数'], semester:c['建议修读学期'], group:c['所属选修组'],
      remarks:c['备注'], page:c['pdf页码'], printedPage:c['印刷页码'], direction:c['所属方向'] || c['_方向名'] || null,
    };
  });
  const lookup = new Map(courses.map(c => [c.recordId, c.id]));
  function resolve(ids) {
    return (ids || []).map(r => {
      if (!lookup.has(r)) throw new Error(`${id}: unknown member record ${r}`);
      return lookup.get(r);
    });
  }
  const groups = (d.elective_groups || []).map(g => ({
    ...g, memberIds:resolve(g['成员记录ID']), pages:g['跨页'] || g['来源页码'] || [],
    children:(g['子模块要求'] || []).map(s => ({ ...s, memberIds:resolve(s['成员记录ID']) })),
  }));
  const byGroup = new Map(groups.map(g => [g['组编号'], g]));
  for (const c of courses) {
    if (c.group && !byGroup.get(c.group)?.memberIds.includes(c.id)) throw new Error(`${id}: inconsistent course group ${c.recordId}`);
  }
  for (const g of groups) {
    for (const mid of g.memberIds) if (courses.find(c => c.id === mid)?.group !== g['组编号']) throw new Error(`${id}: inconsistent group member ${mid}`);
    for (const s of g.children) if (!s.memberIds.every(mid => g.memberIds.includes(mid))) throw new Error(`${id}: child outside parent ${g['组编号']}`);
  }
  return {
    dataRevision:d.meta?.['转换器版本'] || 'legacy', schemaVersion:2, courses, groups,
    directions:(d.direction_groups || []).map(g => ({
      name:g['方向'], memberIds:resolve(g['成员课程']), modules:g['所属模块'],
      constraint:g['同方向约束'], poolCredits:g['每方向学分合计'], pages:g['来源页码'] || [],
    })),
  };
}

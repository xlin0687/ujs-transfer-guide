import assert from 'node:assert/strict';
import { comparePlans, creditsOf } from '../src/compare.js';
import { foundationalReplacementPolicy } from '../src/foundational-replacements.js';

export const minimumReferenceGap = 19;

// Both the ordinary build and the historical-source importer call this same
// calculation. Imported gaps are provenance, never a cache of today's engine.
export async function recalculateReferenceGaps(source, { catalog, loadPlan }) {
  assert(Array.isArray(source.rows), '参考列表缺少记录');
  const ids=new Set(catalog.plans.map(plan=>plan.id));
  const plans=new Map();
  const plan=id=>{
    assert(ids.has(id),`参考记录的培养方案未收录：${id}`);
    if(!plans.has(id))plans.set(id,Promise.resolve(loadPlan(id)));
    return plans.get(id);
  };
  const changes=[];
  let recomputedCount=0,suppliedCount=0;
  const calculatedRows=[];
  for(const row of source.rows){
    assert(Number.isFinite(row.gap)&&row.gap>=0, '参考记录不能将未知学分当作0');
    if(row.provenance==='supplied'){
      calculatedRows.push({...row});
      suppliedCount++;
      continue;
    }
    assert.equal(row.provenance,'website','未知的参考记录来源');
    assert(row.originalPlanId&&row.targetPlanId,'网站核算记录缺少培养方案');
    const [original,target]=await Promise.all([plan(row.originalPlanId),plan(row.targetPlanId)]);
    const comparison=comparePlans(original,target,{scope:'2'});
    const required=comparison.rows.filter(item=>item.course.nature==='必修');
    const direct=creditsOf(required.filter(item=>item.status==='matched').map(item=>item.course));
    const replaceable=creditsOf(required.filter(item=>item.status==='replaceable').map(item=>item.course));
    const total=creditsOf(required.map(item=>item.course));
    assert.equal(Math.round((direct+replaceable+comparison.missingRequiredCredits)*100),Math.round(total*100),'目标必修学分未对账');
    const gap=comparison.missingRequiredCredits;
    calculatedRows.push({...row,gap});
    recomputedCount++;
    if(gap!==row.gap)changes.push({year:row.year,originalMajor:row.originalMajor,targetMajor:row.targetMajor,previousGap:row.gap,gap,replacedRequiredCredits:replaceable});
  }
  const rows=calculatedRows.filter(row=>row.gap>=minimumReferenceGap);
  const removed=calculatedRows.filter(row=>row.gap<minimumReferenceGap);
  const counts=group=>({
    rowCount:group.length,
    firstYearComparableCount:group.filter(row=>row.firstYearComparable).length,
    provenanceCounts:{website:group.filter(row=>row.provenance==='website').length,supplied:group.filter(row=>row.provenance==='supplied').length},
  });
  const years=source.meta.years||[...new Set(calculatedRows.map(row=>row.year))].sort();
  const recentYears=source.meta.recentYears||years.slice(-2);
  const annual=years.map(year=>{
    const previous=source.meta.annual?.find(item=>item.year===year)||{year};
    return {...previous,...counts(rows.filter(row=>row.year===year)),excludedBelowMinimumCount:(previous.excludedBelowMinimumCount||0)+removed.filter(row=>row.year===year).length};
  });
  const data={...source,meta:{...source.meta,...counts(rows),
    minimumGap:minimumReferenceGap,
    excludedBelowMinimumCount:(source.meta.excludedBelowMinimumCount||0)+removed.length,
    recentFirstYearComparableCount:rows.filter(row=>recentYears.includes(row.year)&&row.firstYearComparable).length,
    annual,
    caveats:[...(source.meta.caveats||[]).filter(note=>!note.startsWith('零学分差仍保留')&&!note.startsWith('仅收录学分差')),`仅收录学分差不少于${minimumReferenceGap}学分的历史转向，此筛选条件不是学院降级线。`],
    scope:'第一学年（第1—2学期）目标专业待修必修学分，已扣除直接对应和可替换课程，包含待确认项',
    replacementPolicy:foundationalReplacementPolicy,
    calculationSource:'comparePlans(scope:2)',
  },rows};
  return {data,summary:{recomputedCount,suppliedCount,removedBelowMinimumCount:removed.length,changedCount:changes.length,decreasedCount:changes.filter(row=>row.gap<row.previousGap).length,increasedCount:changes.filter(row=>row.gap>row.previousGap).length,changes}};
}

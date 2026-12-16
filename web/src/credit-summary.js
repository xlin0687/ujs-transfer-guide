import { directionChoices, inDirection } from './curriculum.js';

const rounded = n => Math.round(n * 100) / 100;
const categoryOf = value => value || '未注明';

// Compulsory credits come from individual course rows. Electives are the
// required subtotal in the detailed curriculum, never the sum of the pool.
// The separate allocation table is intentionally not read here.
export function calculateCreditSummary(plan, direction = '') {
  const courses = plan.courses || [];
  const choices = directionChoices(plan);
  const variants = direction && choices.some(d => d.name === direction) ? [direction]
    : choices.length ? choices.map(d => d.name) : [''];
  const electiveRows = (plan.summary?.['课程表小计/合计'] || [])
    .filter(s => s['行类型'] === '小计' && s['所属性质'] === '选修');
  const categories = [...new Set([
    ...courses.map(c => categoryOf(c.category)),
    ...electiveRows.map(s => categoryOf(s['所属类别'])),
  ])];
  const rows = categories.map(category => {
    const compulsory = courses.filter(c => c.kind === '课程' && c.nature === '必修' && categoryOf(c.category) === category);
    const totals = variants.map(selected => {
      const members = compulsory.filter(c => inDirection(plan, c, selected));
      return members.every(c => typeof c.credits === 'number' && Number.isFinite(c.credits))
        ? rounded(members.reduce((sum,c) => sum+c.credits,0)) : null;
    });
    const required = totals.every(n => n !== null && n === totals[0]) ? totals[0] : null;
    const elective = electiveRows.filter(s => categoryOf(s['所属类别']) === category);
    const hasElectives = courses.some(c => c.nature === '选修' && categoryOf(c.category) === category);
    const electiveCredits = hasElectives && !elective.length ? null
      : elective.every(s => typeof s['学分'] === 'number' && Number.isFinite(s['学分']))
        ? rounded(elective.reduce((sum,s) => sum+s['学分'],0)) : null;
    return {category, required, elective:electiveCredits,
      total:required !== null && electiveCredits !== null ? rounded(required+electiveCredits) : null,
      requiredPages:[...new Set(compulsory.map(c=>c.page).filter(Number.isInteger))],
      electivePages:[...new Set(elective.map(s=>s['pdf页码']).filter(Number.isInteger))],
      directionRequired:choices.length ? variants.map((name,i)=>({name,credits:totals[i]})) : [],
    };
  });
  const sum = field => rows.every(r => r[field] !== null) ? rounded(rows.reduce((total,r)=>total+r[field],0)) : null;
  return {basis:'course-details', required:sum('required'), elective:sum('elective'), total:sum('total'), rows,
    direction:direction || null, equalDirectionTotals:variants.length>1 && rows.every(r=>r.required!==null),
    electiveBasis:'课程明细表选修小计（规定修读学分）', statedCredits:plan.statedCredits ?? plan.credits ?? null};
}

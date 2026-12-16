import { stages } from './content.js';
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const strings = value => Array.isArray(value) ? [...new Set(value.filter(x => typeof x === 'string'))] : [];
export function normalizeState(value, planIds = null) {
  const input = record(value) ? value : {};
  const known = id => typeof id === 'string' && (!planIds || planIds.has(id));
  const output = {
    myMajor: known(input.myMajor) ? input.myMajor : null,
    targetMajor: known(input.targetMajor) ? input.targetMajor : null,
    stage: Number.isInteger(input.stage) && input.stage >= 0 && input.stage < stages.length ? input.stage : 0,
    completed: strings(input.completed).filter(id => {
      if (!/^\d-\d$/.test(id)) return false;
      const [stage, task] = id.split('-').map(Number);
      return Boolean(stages[stage]?.tasks[task]);
    }),
    favorites: strings(input.favorites).filter(known),
    passed: {}, comparisons: [], extras: {},
  };
  for (const [id, list] of Object.entries(record(input.passed) ? input.passed : {})) {
    if (known(id)) output.passed[id] = strings(list);
  }
  for (const [id, list] of Object.entries(record(input.extras) ? input.extras : {})) {
    if (!known(id) || !Array.isArray(list)) continue;
    output.extras[id] = list.filter(c => record(c) && typeof c.id === 'string' && typeof c.name === 'string' && Number.isFinite(c.credits) && c.credits >= 0 && (c.hours == null || (Number.isFinite(c.hours) && c.hours >= 0))).map(c => ({ ...c, kind:'课程', code:typeof c.code==='string'?c.code:null }));
  }
  if (Array.isArray(input.comparisons)) {
    output.comparisons = input.comparisons.filter(c => record(c) && typeof c.title === 'string' && typeof c.hash === 'string' && /^#\/compare(?:\?|$)/.test(c.hash)).map(c => ({ title:c.title, hash:c.hash, date:typeof c.date==='string'?c.date:'' }));
  }
  return output;
}

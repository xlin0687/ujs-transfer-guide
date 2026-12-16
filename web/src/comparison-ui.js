import { esc, num } from './ui.js';

export const comparisonStatusLabels={matched:'预估对应',replaceable:'可替换',pending:'待确认',missing:'未直接对应'};

export function comparisonSourceHtml(row) {
  const sources=row.sources||(row.source?[row.source]:[]);
  return sources.length?sources.map(c=>`<span class="comparison-source-course">${esc(c.name)}<small>${num(c.credits)} 学分 · ${num(c.hours)} 学时</small></span>`).join('')+(row.status==='replaceable'?`<small class="comparison-replacement-reason">${esc(row.reason)}</small>`:''):'—';
}

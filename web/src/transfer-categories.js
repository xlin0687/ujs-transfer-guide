import { esc, icon } from './ui.js';

// Application year and curriculum version are independent. This list comes
// from section six of the user-provided transfer handbook, not application counts.
export const transferCategoryYear = 2026;
export const aCategoryNames = Object.freeze([
  '机械设计制造及其自动化', '光电信息科学与工程', '电气工程及其自动化',
  '电子信息工程', '机器人工程', '自动化', '计算机科学与技术', '软件工程',
  '通信工程', '物联网工程', '信息安全', '智能科学与技术', '微电子科学与工程',
  '法学', '汉语言文学（师范）', '口腔医学',
]);
const normalize = name => String(name || '').replace(/\s/g, '').replace(/\(/g, '（').replace(/\)/g, '）');
const aNames = new Set(aCategoryNames.map(normalize));

export function categoryMajorName(plan) {
  // Preserve 师范: it changes the classification of 汉语言文学.
  return normalize(plan.name).replace(/（(?:卓越|吴仲华班|拔尖计划)）$/, '');
}
export function transferCategory(plan) {
  return aNames.has(categoryMajorName(plan)) ? 'A' : 'B';
}
export function categoryBadge(plan) {
  const category = transferCategory(plan);
  const special = ['卓越','吴仲华班','拔尖计划','第二学士学位'].includes(plan.track);
  return `<span class="transfer-category category-${category.toLowerCase()}" data-transfer-category="${category}" title="${transferCategoryYear}年分类参考${special?'，按所属专业标注，项目接收要求另查通知':''}">${category}类${special?'（所属专业）':''}</span>`;
}
export function transferCategoriesPanel(plans, favorites = []) {
  const byId = new Map(plans.map(p => [p.id, p]));
  const saved = favorites.map(id => byId.get(id)).filter(Boolean);
  return `<details class="transfer-categories favorite-categories" id="transfer-categories">
    <summary><span class="btn small flow-entry-link">查看专业类别 ${icon('down',15)}</span><span class="favorite-category-results">${saved.length ? saved.map(p => `<span class="favorite-category-item" data-favorite-category="${esc(p.id)}"><span>${esc(p.name)}</span>${categoryBadge(p)}</span>`).join('') : '<span class="favorite-category-empty">还没有收藏专业</span>'}</span></summary>
  </details>`;
}

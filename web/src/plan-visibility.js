// Keep the source curriculum data intact while excluding these variants from
// every public plan selector, list and course-search result.
export function isVisiblePlan(plan) {
  return !/第二学士学位|卓越|吴[仲中]华班|拔尖计划/.test(`${plan.name || ''} ${plan.track || ''}`);
}

export function visibleCatalog(source) {
  const plans = source.plans.filter(isVisiblePlan);
  const ids = new Set(plans.map(p => p.id));
  return {
    ...source,
    plans,
    courseCount: plans.reduce((sum, p) => sum + (p.courseCount || 0), 0),
    popular: (source.popular || []).filter(p => ids.has(p.planId)),
  };
}

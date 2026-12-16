import { esc, icon, empty, external } from './ui.js';

export const downgradePolicySources = {
  previous: 'https://xxgk.ujs.edu.cn/__local/9/6F/E0/5093C14931FFD978EB65D116C66_76748168_239E4.pdf#page=8',
  current: 'https://mengxi.ujs.edu.cn/__local/7/7D/47/BB6D728A914FCE6E4455D61AAE1_09662A95_41D07.pdf#page=10',
};

const pageSize = 25;
const textKey = value => String(value || '').normalize('NFKC').replace(/\s+/g, '').toLowerCase();

export function filterDowngradeRows(rows, filters) {
  const source = textKey(filters.source);
  const target = textKey(filters.target);
  return rows.filter(row =>
    row.gap >= 19 &&
    (!source || textKey(row.originalMajor).includes(source)) &&
    (!target || textKey(row.targetMajor).includes(target)) &&
    (!filters.college || row.targetCollege === filters.college) &&
    (filters.year === 'all' || (filters.year === 'recent' ? row.year >= 2025 && row.year <= 2026 : row.year === Number(filters.year))) &&
    (!filters.firstYearOnly || row.firstYearComparable)
  );
}

export function readDowngradeFilters(params = new URLSearchParams()) {
  const year = params.get('year') || 'recent';
  const page = Number(params.get('page') || 1);
  return {
    source: params.get('source') || '', target: params.get('target') || '',
    college: params.get('college') || '',
    year: ['recent', 'all', '2023', '2024', '2025', '2026'].includes(year) ? year : 'recent',
    firstYearOnly: params.get('cohort') !== 'all',
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  };
}

export function mountDowngradeReference(main, data, { params = new URLSearchParams(), plans = [] } = {}) {
  const filters = readDowngradeFilters(params);
  const colleges = [...new Set(data.rows.map(row => row.targetCollege).filter(Boolean))].sort((a,b) => a.localeCompare(b,'zh-CN'));
  if (filters.college && !colleges.includes(filters.college)) filters.college = '';
  const visiblePlanIds = new Set(plans.map(plan => plan.id));
  main.innerHTML = `<article class="downgrade-page">
    <a class="back-link" href="#/flow">← 返回转专业流程</a>
    <header class="page-heading downgrade-heading"><div><h1>往年降级参考</h1><p>查找原专业与转入专业，了解往年降级案例的预估学分差。</p></div></header>
    <section class="downgrade-notice" aria-labelledby="downgrade-notice-heading">
      <h2 id="downgrade-notice-heading">查看前请注意</h2>
      <p class="downgrade-threshold"><strong>关于26学分：</strong>2018版办法曾规定，转专业后需补修学分超过26学分，原则上应降年级学习。2024版改为由转入学院结合专业课程要求和学生学业情况确定年级，并自2024年9月1日起施行、废止旧办法。</p>
      <ul class="downgrade-cautions">
        <li>不同学院、专业的补修认定与年级安排可能不同，请以申请当年的学院审核为准，不能直接套用统一的26学分线。</li>
        <li>学分差按现有2024版培养方案计算第一学年待修必修学分，已扣除直接对应及可替换课程，仍包含待确认项，可能与当年实际认定的补修学分不同。</li>
        <li>以下均为已观察到降级的历史转向。案例最低值不等于学院降级线，没有匹配案例也不代表不会降级。<strong>以下数据仅供参考。</strong></li>
      </ul>
      <div class="downgrade-policy-links">${external(downgradePolicySources.previous,'2018版办法（历史规定）')}${external(downgradePolicySources.current,'2024版办法（第28条）')}</div>
    </section>
    <section class="downgrade-data" aria-labelledby="downgrade-table-heading">
      <div class="downgrade-data-heading"><h2 id="downgrade-table-heading">查找降级案例</h2><p>默认展示2025—2026年一年级转入的可比案例，也可筛选其他年份。</p></div>
      <form class="downgrade-filters" role="search" aria-label="检索往年降级案例">
        <label>转出专业（原专业）<input id="downgrade-source" type="search" maxlength="100" placeholder="例如：通信工程" value="${esc(filters.source)}"></label>
        <label>转入专业<input id="downgrade-target" type="search" maxlength="100" placeholder="例如：计算机科学与技术" value="${esc(filters.target)}"></label>
        <label>转入学院<select id="downgrade-college"><option value="">全部学院</option>${colleges.map(college=>`<option value="${esc(college)}" ${filters.college===college?'selected':''}>${esc(college)}</option>`).join('')}</select></label>
        <label>名单年份<select id="downgrade-year">${[['recent','2025—2026年'],['2026','2026年'],['2025','2025年'],['2024','2024（历史）'],['2023','2023（历史）'],['all','全部年份']].map(([value,label])=>`<option value="${value}" ${filters.year===value?'selected':''}>${label}</option>`).join('')}</select></label>
      </form>
      <div class="downgrade-options"><label class="checkbox"><input id="downgrade-first-year" type="checkbox" ${filters.firstYearOnly?'checked':''}>仅看一年级转入案例</label><button class="text-link" type="button" id="downgrade-reset">清空筛选</button></div>
      <div class="downgrade-results-meta"><p id="downgrade-caption" aria-live="polite"></p><p class="downgrade-history-note" id="downgrade-history-note" hidden>2023—2024年为历史案例，政策、培养方案与课程认定口径可能不同，请结合对应年度情况查看。</p></div>
      <div id="downgrade-results"></div>
      <div class="downgrade-pagination" id="downgrade-pagination"><button class="btn small" id="downgrade-prev" type="button">上一页</button><p id="downgrade-page-status"></p><button class="btn small" id="downgrade-next" type="button">下一页</button></div>
      <p class="downgrade-method">单位：学分。仅展示学分差不少于19学分的记录，此筛选条件不代表学院降级线。统计第一学年（第1—2学期）目标专业待修必修学分，扣除直接对应和可替换课程，包含待确认项；同年相同专业转向合并为一条记录，不代表人数。一年级转入按原年级为名单年份前一年筛选。缺培养方案且无可用学分值的${esc(data.meta.excludedMissingPlanCount)}条转向未纳入；${esc(data.meta.provenanceCounts.supplied)}条数值沿用已整理的原表。</p>
    </section>
  </article>`;

  const get = selector => main.querySelector(selector);
  const source = get('#downgrade-source'), target = get('#downgrade-target');
  const college = get('#downgrade-college'), year = get('#downgrade-year');
  const firstYear = get('#downgrade-first-year');
  function remember() {
    const query = new URLSearchParams();
    if (filters.source) query.set('source',filters.source);
    if (filters.target) query.set('target',filters.target);
    if (filters.college) query.set('college',filters.college);
    if (filters.year !== 'recent') query.set('year',filters.year);
    if (!filters.firstYearOnly) query.set('cohort','all');
    if (filters.page > 1) query.set('page',String(filters.page));
    const hash = '#/downgrade-reference'+(query.size?'?'+query.toString():'');
    window.history.replaceState(window.history.state,'',hash);
  }
  function draw() {
    const matches = filterDowngradeRows(data.rows,filters);
    const pages = Math.max(1,Math.ceil(matches.length/pageSize));
    filters.page = Math.min(filters.page,pages);
    const offset = (filters.page-1)*pageSize;
    const shown = matches.slice(offset,offset+pageSize);
    get('#downgrade-caption').textContent = matches.length ? `找到 ${matches.length} 条转向记录 · 本页 ${offset+1}—${offset+shown.length} 条` : '找到 0 条转向记录';
    get('#downgrade-history-note').hidden = !matches.some(row=>row.year<=2024) && !['2023','2024','all'].includes(filters.year);
    get('#downgrade-results').innerHTML = shown.length ? `<div class="table-wrap downgrade-table" tabindex="0" role="region" aria-label="降级案例表格，可横向滚动"><table><thead><tr><th scope="col">年份</th><th scope="col">原专业</th><th scope="col">转入专业</th><th scope="col">预估学分差</th></tr></thead><tbody id="downgrade-rows">${shown.map(row=>{
      const canCompare = visiblePlanIds.has(row.originalPlanId) && visiblePlanIds.has(row.targetPlanId);
      const link = '#/compare?'+new URLSearchParams({source:row.originalPlanId,target:row.targetPlanId,scope:'2'});
      const targetText = canCompare ? `<a class="text-link" href="${esc(link)}" title="对比${esc(row.originalMajor)}与${esc(row.targetMajor)}的课程">${esc(row.targetMajor)} ${icon('arrow',13)}</a>` : esc(row.targetMajor);
      return `<tr><td>${esc(row.year)}</td><td>${esc(row.originalMajor)}</td><td>${targetText}</td><td>${esc(row.gap)}</td></tr>`;
    }).join('')}</tbody></table></div>` : empty('没有找到匹配的降级案例','试试专业名称的一部分、其他年份，或清空筛选；没有案例不代表不会降级。');
    get('#downgrade-prev').disabled = filters.page===1;
    get('#downgrade-next').disabled = filters.page===pages;
    get('#downgrade-page-status').textContent = `第 ${filters.page} / ${pages} 页`;
    get('#downgrade-pagination').hidden = matches.length===0;
    remember();
  }
  function change() {
    Object.assign(filters,{source:source.value.trim(),target:target.value.trim(),college:college.value,year:year.value,firstYearOnly:firstYear.checked,page:1});
    draw();
  }
  get('.downgrade-filters').addEventListener('submit',event=>{event.preventDefault();change();});
  source.addEventListener('input',change); target.addEventListener('input',change);
  for (const control of [college,year,firstYear]) control.addEventListener('change',change);
  get('#downgrade-reset').addEventListener('click',()=>{
    source.value=''; target.value=''; college.value=''; year.value='recent'; firstYear.checked=true;
    change(); source.focus();
  });
  get('#downgrade-prev').addEventListener('click',()=>{filters.page--;draw();get('#downgrade-table-heading').scrollIntoView({block:'start',behavior:'auto'});});
  get('#downgrade-next').addEventListener('click',()=>{filters.page++;draw();get('#downgrade-table-heading').scrollIntoView({block:'start',behavior:'auto'});});
  draw();
}

import { esc, icon, empty } from './ui.js';

export function mountHistory(main, data) {
  main.innerHTML = `<a class="back-link" href="#/flow">← 返回转专业流程</a>
    <div class="page-heading"><div><h1>往年转专业数据</h1><p>${esc(data.year)} 年报名与接收名额 · 数据截至 ${esc(data.asOf)}</p></div></div>
    <p class="data-note">来源：用户提供的《${esc(data.source)}》“${esc(data.sheet)}”。原表未列 A / B 类别，判断专业类别请查对应年度的分类通知。<a class="text-link" href="#/sources?category=政策">查看官方通知入口 ${icon('arrow',14)}</a></p>
    <div class="filter-bar">
      <label class="search-box">${icon('search')}<input id="history-query" type="search" placeholder="搜索专业名称或学院" aria-label="搜索往年专业数据"></label>
      <label>学院<select id="history-college"><option value="">全部学院</option>${[...new Set(data.rows.map(r=>r.college))].sort((a,b)=>a.localeCompare(b,'zh-CN')).map(c=>`<option>${esc(c)}</option>`).join('')}</select></label>
      <label>排序<select id="history-sort"><option value="source">原表顺序</option><option value="applicants">报名人数从多到少</option><option value="places">接收名额从多到少</option></select></label>
    </div>
    <p class="result-caption" id="history-caption" aria-live="polite"></p>
    <div id="history-results"></div>
    <p class="data-note">报名人数是该时点的报名记录，不是最终录取人数。报名与名额比＝报名人数÷接收名额，不代表个人录取概率。原表总览与专业明细的名额合计不一致，本页逐条展示专业明细，不合并为全校总名额。未来申请的专业类别与名额以对应年度通知为准。</p>`;
  const query = main.querySelector('#history-query');
  const college = main.querySelector('#history-college');
  const sort = main.querySelector('#history-sort');
  function draw() {
    const text = query.value.trim().toLowerCase();
    const rows = data.rows.filter(r=>(!text || `${r.name} ${r.college}`.toLowerCase().includes(text)) && (!college.value || r.college===college.value));
    if (sort.value!=='source') rows.sort((a,b)=>b[sort.value]-a[sort.value] || a.rank-b.rank);
    main.querySelector('#history-caption').textContent = `${data.year} 年 · 找到 ${rows.length} 条专业记录`;
    main.querySelector('#history-results').innerHTML = rows.length ? `<div class="table-wrap"><table><thead><tr><th>专业</th><th>学院</th><th>报名人数</th><th>接收名额</th><th>报名与名额比</th></tr></thead><tbody>${rows.map(r=>`<tr><td><strong>${esc(r.name)}</strong></td><td>${esc(r.college)}</td><td>${r.applicants}</td><td>${r.places}</td><td>${r.places>0?`${(r.applicants/r.places).toFixed(2)}:1`:'—'}</td></tr>`).join('')}</tbody></table></div>` : empty('没有找到相关专业','换一个关键词或选择其他学院。');
  }
  query.oninput = draw;
  college.onchange = draw;
  sort.onchange = draw;
  draw();
}

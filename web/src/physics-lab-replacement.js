import { esc, icon } from './ui.js';
import { physicsLabRules as rules } from './physics-lab-replacement-data.js';

export function physicsLabReplacementPage() {
  return `<article class="physics-lab-page">
    <a class="text-link physics-lab-back" href="#/flow?section=replacement">← 返回课程替换规则</a>
    <header class="page-heading physics-lab-heading">
      <div><span class="eyebrow">2026 年转专业 · 课程替换</span><h1>大学物理实验替换规则</h1><p>课程替换、补实验与成绩认定相关原文，按转入前后的课程类别查阅。</p></div>
    </header>
    <section class="physics-lab-file" aria-label="原文件下载">
      ${icon('file', 24)}<div><h2>${esc(rules.documentTitle)}</h2><p>原始说明文件 · DOCX</p></div>
      <a class="btn small" href="${esc(rules.fileUrl)}" download="${esc(rules.documentTitle)}.docx">${icon('download', 16)}下载原文件</a>
    </section>
    <p class="physics-lab-scope">适用范围：2026 年转专业。原文中的“本学期”为 2026—2027 学年第一学期，“下学期”为第二学期。以下保留相关原文，完整说明见原文件。</p>
    <section class="physics-lab-section" aria-labelledby="physics-lab-general">
      <h2 id="physics-lab-general">课程替换规则原文</h2>
      <p>${esc(rules.generalRules)}</p>
    </section>
    <section class="physics-lab-section physics-lab-exception" aria-labelledby="physics-lab-exception">
      <h2 id="physics-lab-exception">BI/CI 与 BII/CII 替换 D 的限制</h2>
      <h3>${esc(rules.exceptionQuestion)}</h3><p>${esc(rules.exceptionAnswer)}</p>
    </section>
    <section class="physics-lab-section" aria-labelledby="physics-lab-categories">
      <h2 id="physics-lab-categories">先确认课程类别</h2>
      <p>${esc(rules.classification)}</p>
      <details class="physics-lab-category-list"><summary><span>专业与课程类别对照（原文）</span>${icon('down', 16)}</summary>
        <div>${rules.categories.map(category => `<h3>${esc(category.title)}</h3><p>${esc(category.majors)}</p>`).join('')}
        <p>${esc(rules.classificationNote)}</p><p>${esc(rules.classificationExample)}</p></div>
      </details>
    </section>
    <section class="physics-lab-section" aria-labelledby="physics-lab-cases">
      <h2 id="physics-lab-cases">按转入情况查看</h2>
      <p class="physics-lab-case-note">保留原文件条目编号；展开对应情况，查看替换、补实验和成绩认定要求。</p>
      <div class="physics-lab-cases">${rules.cases.map((item, index) => `<details class="physics-lab-case" id="physics-lab-case-${index}">
        <summary><span>${esc(item.title)}</span>${icon('down', 17)}</summary>
        <div class="physics-lab-case-body">${item.paragraphs.map(paragraph => paragraph.subheading
          ? `<h3>${esc(paragraph.text)}</h3>` : `<p>${esc(paragraph.text)}</p>`).join('')}</div>
      </details>`).join('')}</div>
    </section>
    <footer class="physics-lab-footer"><a class="text-link" href="#/flow?section=replacement">← 返回课程替换规则</a><a class="text-link" href="${esc(rules.fileUrl)}" download="${esc(rules.documentTitle)}.docx">下载原文件 ${icon('download', 16)}</a></footer>
  </article>`;
}

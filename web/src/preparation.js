import { esc, icon, external } from './ui.js';

const videoUrl = 'https://www.bilibili.com/video/BV1YmTd6PEYJ/';
const knowledgeUrl = 'https://www.yuque.com/u2333-ohan5/igoyap';

export function preparationSubjectLink(subject) {
  if (subject !== '专业基础综合') return '';
  return `<a class="exam-preparation-link" href="#/preparation?subject=computing">${icon('book', 21)}<span><strong>查看计算机备考资料</strong><small>计算机基础、C 语言讲义与练习资料</small></span>${icon('arrow', 18)}</a>`;
}

function fileSize(bytes) {
  return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileRow(file) {
  const format = file.format.toUpperCase();
  return `<li class="preparation-file" data-resource="${esc(file.id)}">
    <span class="preparation-file-icon" aria-hidden="true">${icon(file.format === 'pdf' ? 'file' : 'book', 22)}</span>
    <div class="preparation-file-copy"><h3>${esc(file.title)}</h3><p>${esc(file.description)}</p><div class="preparation-file-meta"><span>${format}</span>${file.pages ? `<span>${file.pages} 页</span>` : ''}<span>${fileSize(file.bytes)}</span>${file.note ? `<span>${esc(file.note)}</span>` : ''}</div></div>
    <div class="preparation-file-actions">${file.format === 'pdf' ? `<a class="text-link" href="${esc(file.url)}" target="_blank" rel="noopener noreferrer" aria-label="在线查看：${esc(file.title)}">在线查看 ${icon('external', 14)}</a>` : ''}<a class="btn small" href="${esc(file.url)}" download="${esc(file.fileName)}" aria-label="下载：${esc(file.title)}">下载 ${icon('download', 15)}</a></div>
  </li>`;
}

function filesSection(files, section, title, description) {
  const items = files.filter(file => file.section === section);
  if (!items.length) return '';
  return `<section class="preparation-file-group"><div class="preparation-group-heading"><h2>${title}</h2><p>${description}</p></div><ul class="preparation-file-list">${items.map(fileRow).join('')}</ul></section>`;
}

function videoSection() {
  return `<section class="preparation-video"><span class="preparation-video-label">B站 · 同学分享</span><h2>26江苏大学<br>计算机转专业抢救课</h2><p>分享内容包含 C 语言算法、计算机基础讲解与 C 语言难点。</p>${external(videoUrl, '去B站观看', 'btn primary')}<p class="preparation-video-note">课程名称与内容介绍由同学提供。</p></section>`;
}

function computing(files) {
  return `<div class="preparation-layout"><div class="preparation-main">
    <div class="preparation-topic-intro"><h2>从基础到练习，按需取用</h2><p>先对照目标专业的考试范围，再用讲义梳理知识点、用练习查漏补缺。PDF 可在线查看，Word 答案可下载后阅读。</p></div>
    ${filesSection(files, 'basics', '基础复习', '计算机基础练习与 C 语言综合资料。')}
    ${filesSection(files, 'topics', '专题与算法', '围绕指针、结构体与常见算法集中练习。')}
    ${filesSection(files, 'practice', '试卷与参考答案', '课程试卷和实训练习答案，适合练习后核对。')}
    <section class="preparation-experience"><div class="preparation-group-heading"><h2>往年考题回忆</h2><p>同学提供的 2024—2025 年回忆，供安排复习时参考。</p></div><dl class="preparation-recollections"><div><dt>2024、2025 年 · C 语言</dt><dd>回忆中提到链表，复习时可以结合指针、结构体与相关练习一起梳理。</dd></div><div><dt>2025 年 · 论述题</dt><dd>回忆中提到模块化编程的优点，建议练习用自己的话说明程序拆分和函数组织的思路。</dd></div><div><dt>2024 年 · 计算机基础</dt><dd>回忆中提到训练集、验证集、测试集的区别，可作为查漏补缺的知识点。</dd></div></dl><p class="preparation-note">往年回忆与课程练习供备考参考，考试范围以对应年度正式大纲为准。</p></section>
  </div><aside class="preparation-aside">${videoSection()}<section class="preparation-reading-order"><h2>怎么用这些资料</h2><ol><li>先看对应年度的考试科目和范围。</li><li>基础薄弱时，先梳理讲义与课程。</li><li>按指针、结构体、算法逐项练习。</li><li>独立做题后，再核对参考答案。</li></ol>${external(knowledgeUrl, '2026 转专业知识库')}<p class="preparation-note">同学提供的语雀资料入口。</p></section></aside></div>`;
}

export function mathPreparationGuide() {
  return `<section class="preparation-math-guide"><div class="preparation-topic-intro"><h2>用高数 A 期末卷练习</h2><p>根据同学提供的往年经验，转专业高数考试的难度与高数 A 的期末考试大致相当。</p></div><ol class="preparation-study-steps"><li><strong>先确定复习范围</strong><p>对照对应年度转专业考试大纲，梳理需要复习的章节。</p></li><li><strong>用往年试卷练习</strong><p>可自行到校内打印店咨询购买高数 A 往年期末试卷，结合考试范围安排练习。</p></li><li><strong>按薄弱章节补课</strong><p>同学推荐 B站「框框老师」的高数课程，可以按自己的基础和需要选择章节学习。</p></li></ol><p class="preparation-note">难度对比来自往年经验，具体试题和考试范围以对应年度安排为准。</p></section>`;
}

export function preparationPage(data) {
  return `<div class="preparation-page"><a class="back-link" href="#/flow">← 返回转专业流程</a><div class="page-heading preparation-heading"><div><h1>笔试备考资料</h1><p>计算机基础与 C 语言讲义、专题练习及参考答案。</p></div><span class="preparation-origin">同学分享 · 备考参考</span></div>
    ${computing(data.files)}
    <p class="preparation-footer-note">讲义、视频与经验来自同学分享；正式考试要求请结合对应年度学校和学院通知确认。</p></div>`;
}

import { esc, icon, external } from './ui.js';
import { preparationSubjectLink } from './preparation.js';

// 2026 reference from the supplied handbook, sections 32, 34, 38, 40 and 42.
// These are examination requirements, independent of curriculum course rows.
export const examReferenceYear = 2026;
const mathMajors = new Set([
  '光电信息科学与工程','机械设计制造及其自动化','电气工程及其自动化',
  '电子信息工程','机器人工程','自动化','计算机科学与技术','软件工程',
  '通信工程','物联网工程','信息安全','智能科学与技术','微电子科学与工程',
]);
const computingMajors = new Set([
  '计算机科学与技术','软件工程','通信工程','物联网工程','信息安全','智能科学与技术',
]);
const normalize = name => String(name || '').replace(/\s/g,'').replace(/\(/g,'（').replace(/\)/g,'）');

// Scope, formats and books below are from the supplied handbook, sections 33–42.
// Preserve the reference year: these are not newly verified annual requirements.
const subjectContent = {
  '高等数学': {
    source: '手册第三十三节',
    topics: [
      ['函数、极限与连续', '函数与初等函数、数列极限、函数极限、无穷小与无穷大、两个重要极限、连续与间断点。'],
      ['一元函数微分学', '导数与高阶导数、隐函数与参数方程求导、微分、中值定理、洛必达法则、泰勒公式、单调性、极值与最值、凹凸性与拐点。'],
      ['一元函数积分学', '不定积分、定积分、换元积分、分部积分、广义积分与定积分应用。'],
      ['向量代数与空间解析几何', '向量、数量积与向量积、平面、空间直线、曲面与空间曲线。'],
      ['多元函数微分学', '偏导数、全微分、多元复合函数、隐函数、条件极值与拉格朗日乘数法。'],
      ['二重积分', '直角坐标与极坐标下的计算、几何应用。'],
      ['无穷级数', '常数项级数、审敛法、幂级数、收敛区间、Taylor / Maclaurin 展开。'],
      ['常微分方程', '可分离变量方程、齐次方程、一阶线性方程与 Bernoulli 方程。'],
    ],
  },
  '专业基础综合': {
    source: '手册第三十五至三十七节',
    facts: [['考试时间', '120 分钟'], ['计算机基础', '约 30%'], ['C 语言程序设计', '约 70%']],
    topics: [
      ['计算机基础', '计算机发展中的重要事件与人物、数据类型与表示、计算机安全、人工智能的核心概念及适用性与局限性、计算机伦理。'],
      ['C 语言基础', '标识符、关键字、数据类型、常量与变量、运算符及优先级、scanf / printf 与输入输出。'],
      ['控制结构与基础算法', 'if / else、switch、for、while、do-while、break、continue、嵌套结构，以及最大公约数、素数、数列等基础算法。'],
      ['函数与模块化', '函数定义与调用、值传递与地址传递、局部与全局变量、静态变量、递归与模块化。'],
      ['数组与字符串', '一维与二维数组、strlen、strcpy、strcat，以及排序、查找、插入与删除。'],
      ['指针与内存', '指针变量、地址运算、指针与数组、malloc、free 与内存泄漏。'],
      ['综合应用', '结构体、文件操作、fopen、fread、fwrite 等。'],
    ],
    formats: [['选择题', '10%'], ['填空题', '10%'], ['根据程序写结果', '20%'], ['阅读理解 / 程序填空', '20%'], ['编程题', '20%'], ['论述题', '20%']],
    books: ['《C语言程序设计》· 韩飞、金莹、夏瑜 · 上海交通大学出版社', '《C语言程序设计》· 谭浩强 · 清华大学出版社', '《人工智能与计算机基础》· 卢盛荣 · 北京邮电大学出版社'],
  },
  '大学化学': {
    source: '手册第三十九节',
    topics: [
      ['基础化学', '有效数字、溶液与胶体、电解质、酸碱平衡、溶度积、缓冲溶液、氧化还原、电极电势、原子与分子结构、配位化合物。'],
      ['有机化学', '烃、卤代烃、醇、酚、醚、醛、酮、羧酸及其衍生物、含氮与杂环化合物、糖类、脂类、蛋白质与核酸。'],
    ],
  },
  '大学语文': {
    source: '手册第四十一节',
    facts: [['考试形式', '闭卷笔试']],
    topics: [
      ['文化与文学', '中国传统文化、中外经典文学、文学史与经典篇目。'],
      ['阅读与写作', '阅读理解、文本分析与写作。题型包括填空、简答、论述和写作。'],
    ],
    formats: [['基础知识', '30%'], ['阅读理解与分析', '45%'], ['写作', '25%']],
  },
  '思想政治教育理论': {
    source: '手册第四十二节',
    topics: [
      ['中国近现代史纲要', '复习《中国近现代史纲要》课程内容。'],
      ['思想道德与法治', '复习《思想道德与法治》课程内容。'],
      ['时事政治', '马克思主义中国化时代化最新理论成果、考试对应时段内一年的重要会议与政策，以及国内外重要事件。具体时间范围按当年大纲确认。'],
    ],
  },
};

function subjectDetails(subject) {
  const content = subjectContent[subject];
  if (!content) return '<p class="exam-query-note">具体考试范围请查对应年度大纲。</p>';
  return `${content.facts ? `<dl class="exam-facts">${content.facts.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>` : ''}
    <h4>考试范围</h4><div class="exam-topic-grid">${content.topics.map(([title, text]) => `<section><h5>${esc(title)}</h5><p>${esc(text)}</p></section>`).join('')}</div>
    ${content.formats ? `<div class="exam-detail-section"><h4>题型与分值参考</h4><dl class="exam-format-grid">${content.formats.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl></div>` : ''}
    ${content.books ? `<div class="exam-detail-section"><h4>参考教材</h4><ul class="exam-books">${content.books.map(book => `<li>${esc(book)}</li>`).join('')}</ul></div>` : ''}
    <p class="exam-detail-reference">依据：所提供的转专业手册（${esc(content.source)}），${examReferenceYear} 年参考。具体考试范围、题型与教材按对应年度正式大纲确认。</p>`;
}

export function examSubjects(plan) {
  const name=normalize(plan.name);
  const subjects=[];
  if(mathMajors.has(name))subjects.push({subject:'高等数学',scope:'Ⅰ类申请该专业',sourceSection:32});
  if(computingMajors.has(name))subjects.push({subject:'专业基础综合',scope:'适用申请类型与志愿请核对年度考试科目表',sourceSection:34});
  if(['临床医学','医学影像学'].includes(name))subjects.push({subject:'大学化学',scope:'第一志愿申请该专业',sourceSection:38});
  if(name==='口腔医学')subjects.push({subject:'大学化学',scope:'Ⅰ类申请该专业',sourceSection:38});
  if(['法学','汉语言文学（师范）'].includes(name))subjects.push({subject:'大学语文',scope:'Ⅰ类申请该专业',sourceSection:40});
  if(name==='思想政治教育（师范）')subjects.push({subject:'思想政治教育理论',scope:'申请该专业的学生均须参加，包括第二志愿',sourceSection:42});
  return subjects;
}

export function examSection(plan) {
  const subjects=examSubjects(plan);
  const preparationLinks=subjects.map(exam=>preparationSubjectLink(exam.subject)).join('');
  return `<section class="plan-exams" id="plan-exams" aria-labelledby="plan-exams-heading">
    <div class="section-heading"><h2 id="plan-exams-heading">考试科目</h2><span>${examReferenceYear} 年参考</span></div>
    ${subjects.length?`<ul class="plan-exam-list">${subjects.map(s=>`<li><details class="plan-exam-item"><summary><span class="plan-exam-icon">${icon('file',20)}</span><span class="exam-summary-copy"><strong>${esc(s.subject)}</strong><span>${esc(s.scope)}</span></span><span class="exam-expand-action"><span class="exam-when-closed">展开内容</span><span class="exam-when-open">收起内容</span>${icon('down',17)}</span></summary><div class="exam-detail-body">${subjectDetails(s.subject)}</div></details></li>`).join('')}</ul>`:'<p class="exam-query-note">请按申请类型和志愿，在年度考试科目表中核对该专业的笔试、专业综合考试及面试安排。</p>'}
    ${preparationLinks?`<div class="exam-preparation-links">${preparationLinks}</div>`:''}
    <div class="exam-source-line"><p>${examReferenceYear} 年信息按所提供的转专业手册整理；正式科目与安排以对应年度通知及准考证为准。</p>${external('https://jwc.ujs.edu.cn/xjgl/xj.htm','查看考试科目与大纲入口')}</div>
    ${normalize(plan.name)==='智能科学与技术'?`<details class="preparation-interview-detail"><summary>智能科学与技术：可以进一步了解什么 ${icon('down', 17)}</summary><div><p>同学分享中提到机器学习、深度学习、Transformer 和机器视觉等方向。可以从自己感兴趣的一项出发，了解它研究什么、有哪些应用，再用自己的话说明。</p><p>表达以自己实际理解的内容为基础，准备好解释和追问。</p></div></details>`:''}
  </section>`;
}

import { esc, icon } from './ui.js';
import { transferCategoriesPanel } from './transfer-categories.js';
import { examSubjects } from './exam-subjects.js';
import { mathPreparationGuide } from './preparation.js';

function writtenExamEntries(plans, favorites, targetMajor) {
  const selected = new Set([...favorites, targetMajor]);
  const computing = plans.some(plan => selected.has(plan.id) && examSubjects(plan).some(exam => exam.subject === '专业基础综合'));
  return `<div class="flow-preparation-links"><details class="flow-math-preparation" id="flow-math-preparation"><summary class="btn small flow-entry-link"><span>高数备考建议</span>${icon('down', 15)}</summary><div class="flow-math-body">${mathPreparationGuide()}</div></details>${computing ? `<a class="btn small flow-entry-link" href="#/preparation?subject=computing"><span>计算机备考资料</span>${icon('arrow', 15)}</a>` : ''}</div>`;
}

function selfIntroductionGuide() {
  return `<section class="preparation-introduction"><h2>自我介绍可以这样组织</h2><p class="preparation-intro-outline">当前学习情况 <span>→</span> 转专业动机 <span>→</span> 真实经历与准备 <span>→</span> 对目标专业的了解 <span>→</span> 后续学习计划</p><p>根据自己的经历选择内容，介绍时长和身份信息的表述按面试现场要求调整。</p></section>`;
}

function planShortLabel(plan) {
  return plan.track && plan.track !== '普通培养' && !plan.name.includes(plan.track)
    ? `${plan.name}（${plan.track}）`
    : plan.name;
}

// Direct shortcut from the "查看专业详情" step to the plans the student saved.
function favoritesShelf(plans, favorites) {
  const byId = new Map(plans.map(plan => [plan.id, plan]));
  const picked = [...new Set(favorites)].map(id => byId.get(id)).filter(Boolean);
  if (!picked.length) {
    return `<a class="flow-favorites-empty" href="#/majors" data-favorites-shelf><span class="flow-favorites-empty-icon">${icon('bookmark', 15)}</span><span class="flow-favorites-empty-copy"><b>还没有收藏专业</b><small>在专业卡片上点书签收藏，之后可从这一步直接打开</small></span><span class="flow-favorites-empty-arrow" aria-hidden="true">→</span></a>`;
  }
  const shown = picked.slice(0, 3);
  const rest = picked.length - shown.length;
  return `<div class="flow-favorites" data-favorites-shelf role="group" aria-label="收藏的专业快捷入口"><div class="flow-favorites-head"><span class="flow-favorites-title">${icon('bookmark', 15)}收藏的专业<span class="flow-favorites-count">${picked.length}</span></span><a class="flow-favorites-all" href="#/majors?favorites=1">查看全部 ${icon('arrow', 13)}</a></div><div class="flow-favorites-list">${shown.map(plan => `<a class="flow-favorite-plan" href="#/majors?id=${plan.id}&favorites=1" data-favorite-plan="${esc(plan.id)}" title="查看${esc(planShortLabel(plan))}的专业课程"><span>${esc(planShortLabel(plan))}</span><small>${esc(plan.version)}</small></a>`).join('')}${rest ? `<a class="flow-favorite-more" href="#/majors?favorites=1">还有 ${rest} 个专业</a>` : ''}</div></div>`;
}

function favoritePlansEntry(plans, favorites) {
  return `<details class="flow-favorites-channel" id="flow-favorite-plans"><summary class="btn small flow-entry-link">${icon('bookmark', 15)}<span>查看专业详情</span>${icon('down', 15)}</summary>${favoritesShelf(plans, favorites)}</details>`;
}

function requiredGpaGuide() {
  return `<details class="flow-gpa-guide" id="flow-required-gpa">
    <summary class="btn small flow-entry-link"><span>怎么看必修课GPA</span>${icon('down',15)}</summary>
    <div class="flow-gpa-guide-body">
      <p>教务系统 -&gt; 信息查询 -&gt; 学生学业情况查询</p>
      <img src="./files/required-gpa-guide.jpg" width="1080" height="768" alt="学生学业情况查询页面，红色箭头和方框标出平均学分绩点（GPA）的位置" loading="lazy">
    </div>
  </details>`;
}

function courseReplacementRules() {
  return `<details class="flow-replacement-rules" id="flow-replacement-rules">
    <summary><span>课程替换规则</span>${icon('down',16)}</summary>
    <div class="flow-replacement-rules-body">
      <dl class="flow-replacement-rule-list">
        <div><dt>两个专业都有的课</dt><dd>课程代码相同，而且已经修过并通过，就不用再修。</dd></div>
        <div><dt>高数、大物等同类课程</dt><dd><strong>高学分可以替换低学分，反过来不行。</strong>不同版本的课程还要对照教学内容和学时，再申请替换。</dd></div>
        <div><dt>课程代码不同</dt><dd>需要申请课程替换，审批通过后才算替换成功。名字一样或相近，也不能直接当作同一门课。</dd></div>
        <div><dt>其他课程怎么判断</dt><dd>例如 Python 与 C 语言、外科总论 A/B、工图 B/C 等，要看具体课程内容、学分和学时，再按学院的对应规则办理，不能只按名称替换。</dd></div>
        <div><dt>实验、实践课</dt><dd>和理论课一样，也要逐门核对。已经通过的同代码课程不用重修；还没修过、也不能用已修课程替换的，仍需要补修。</dd></div>
      </dl>
      <a class="btn small flow-entry-link flow-physics-lab-entry" href="#/physics-lab-replacement">大学物理实验替换规则 ${icon('arrow', 15)}</a>
      <div class="flow-replacement-rules-footer"><p>参考：转专业手册、2026 年转专业选课咨询整理。具体申请流程和表格，按新学院的说明办理。</p></div>
    </div>
  </details>`;
}

export function flowSection(plans = [], favorites = [], targetMajor = null) {
  return `<div class="flow-route">
<nav class="route-overview" aria-label="五个阶段路线"><a href="#phase-0" class="" data-jump-phase="0"><span>01</span>决策 · 准备</a><a href="#phase-1" class="" data-jump-phase="1"><span>02</span>报名 · 审核</a><a href="#phase-2" class="" data-jump-phase="2"><span>03</span>考核</a><a href="#phase-3" class="" data-jump-phase="3"><span>04</span>录取 · 公示</a><a href="#phase-4" class="" data-jump-phase="4"><span>05</span>转入 · 衔接</a></nav>

<div class="flow-layout">
  <section aria-labelledby="timeline-heading">
    <div class="section-heading">
      <h2 id="timeline-heading">你的转专业路线</h2>
      <span>5 个阶段 · 22 步 · 日期以当年通知为准</span>
    </div>
    <div class="timeline flow-timeline"><article class="timeline-step phase-card expanded" id="phase-0" data-phase="0"><div class="step-marker">01</div><div class="step-content"><button class="step-toggle" type="button" aria-expanded="true" id="phase-toggle-0" aria-controls="phase-body-0" data-toggle-phase><span><span class="step-time">从产生想法起，至报名前</span><strong>决策 · 准备</strong></span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button><p class="step-intro">先想清楚为什么转、能不能转，再谈怎么准备。</p><div class="step-details" id="phase-body-0" role="region" aria-labelledby="phase-toggle-0" aria-hidden="false"><div class="step-details-inner"><div class="step-details-body"><ol class="flow-nodes"><li><span class="flow-node-no">01</span><div class="flow-node-body"><b>产生一个念头</b><p>也许是一节课、一次实习，或者只是「我好像不太适合这里」。先承认它，再检验它。</p></div></li><li><span class="flow-node-no">02</span><div class="flow-node-body"><b>追问真正的动机</b><p>分清「想离开原专业」和「已经找到更想去的方向」。前者不足以支撑一次转专业。</p></div></li><li><span class="flow-node-no">03</span><div class="flow-node-body"><b>认识目标专业</b><p>不只看名字和热度，看它到底学什么：核心课程、课程强度、实验与实践环节。</p><a class="btn small flow-entry-link" href="#/majors">查看专业列表 <span aria-hidden="true">↗</span></a></div></li><li><span class="flow-node-no">04</span><div class="flow-node-body"><b>查看专业详情</b><p>在教务系统或学院网站找到原专业与目标专业的培养方案，逐门比对课程结构，顺便看清毕业去向。</p>${favoritePlansEntry(plans, favorites)}</div></li><li><span class="flow-node-no">05</span><div class="flow-node-body"><b>确认自己属于哪一类</b><p>对照实施办法确认申请类型、受理条件与限制。Ⅰ类资格需等待学院公布第一学年正式排名，不能用班级排名或大一上学期排名代替。</p>${requiredGpaGuide()}<dl class="type-list"><div><dt>Ⅰ类</dt><dd>一年级升二年级 · 第一学年规定口径的必修课平均学分绩点排名前 50%</dd></div><div><dt>Ⅱ类</dt><dd>竞赛、论文、专利、文学成果等突出表现</dd></div><div><dt>Ⅲ类</dt><dd>符合受理条件的学生 · 只能申请 B 类专业</dd></div><div><dt>Ⅳ类</dt><dd>参军退役、休学创业、海外交流后复学</dd></div><div><dt>Ⅴ类</dt><dd>因疾病或生理原因不宜继续原专业</dd></div></dl></div></li><li><span class="flow-node-no">06</span><div class="flow-node-body"><b>判断专业类别</b><p>不同专业根据热门程度不同分为A/B类,B类专业转专业难度简单,A类除热门专业有一些难度,其他的也并不难.(转专业没有想象中那么难,只要认真准备,基本都能成功.)</p>${transferCategoriesPanel(plans, favorites)}</div></li><li><span class="flow-node-no">07</span><div class="flow-node-body"><b>看清考试科目</b><p>按申请类型、目标专业与志愿查考试科目，下载当年大纲和参考教材。不同专业考试科目可能不同，请认真查看。</p></div></li><li><span class="flow-node-no">08</span><div class="flow-node-body"><b>预估补课情况和降级风险</b><p>每个专业学的课不一样。目标专业要求修、但你还没修过，也不能用已修课程替换的课，就需要补上。两个专业都有的课程，只要代码相同，而且已经修过并通过，就不用再修。</p><p>课程对比可以帮你找出两个专业的课程差异。勾选已经修过的课后，还能预估需要补修哪些课程、多少学分。</p><a class="btn small flow-entry-link" href="#/compare">课程对比 <span aria-hidden="true">↗</span></a><a class="btn small flow-entry-link" href="#/downgrade-reference">往年降级参考 <span aria-hidden="true">↗</span></a><p class="flow-note"><span>转入年级怎么定</span>课程对比可以预估课程缺口，实际补修要求与转入年级，由转入学院结合专业课程要求和个人学业情况审核确定。不同学院的具体认定与安排可能不同。</p></div></li></ol></div></div></div></div></article>
<article class="timeline-step phase-card expanded" id="phase-1" data-phase="1"><div class="step-marker">02</div><div class="step-content"><button class="step-toggle" type="button" aria-expanded="true" id="phase-toggle-1" aria-controls="phase-body-1" data-toggle-phase><span><span class="step-time">当年报名与资格审核期间</span><strong>报名 · 审核</strong></span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button><p class="step-intro">一次报名，两次审核，一份准考证。</p><div class="step-details" id="phase-body-1" role="region" aria-labelledby="phase-toggle-1" aria-hidden="false"><div class="step-details-inner"><div class="step-details-body"><ol class="flow-nodes"><li><span class="flow-node-no">09</span><div class="flow-node-body"><b>系统报名</b><p>登录选课系统，依次进入「报名申请 → 学生转专业申请 → 申报」，填写志愿。</p><p class="flow-note"><span>提醒</span>每人最多填两个志愿，且第二志愿只能填 B 类专业。</p></div></li><li><span class="flow-node-no">10</span><div class="flow-node-body"><b>学院初审</b><p>学院审核申请资格，符合条件的名单在学院公示不少于 3 天，之后将材料报教务处。</p></div></li><li><span class="flow-node-no">11</span><div class="flow-node-body"><b>教务处资格复审</b><p>对申请资格再核一遍。是否通过，以教务系统与教务处通知为准。</p></div></li><li><span class="flow-node-no">12</span><div class="flow-node-body"><b>打印准考证</b><p>登录系统自行打印，考场与座位由教务处统一安排。提前核对考试日期、地点、所需证件与入场要求。</p></div></li></ol></div></div></div></div></article>
<article class="timeline-step phase-card expanded" id="phase-2" data-phase="2"><div class="step-marker">03</div><div class="step-content"><button class="step-toggle" type="button" aria-expanded="true" id="phase-toggle-2" aria-controls="phase-body-2" data-toggle-phase><span><span class="step-time">按准考证与学院通知时间</span><strong>考核</strong></span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button><p class="step-intro">笔试看基础，面试看动机与潜力。</p><div class="step-details" id="phase-body-2" role="region" aria-labelledby="phase-toggle-2" aria-hidden="false"><div class="step-details-inner"><div class="step-details-body"><ol class="flow-nodes"><li><span class="flow-node-no">13</span><div class="flow-node-body"><b>转专业笔试</b><p>相关课程考试，部分专业另设专业综合考试。具体考什么，取决于目标专业与当年的考试科目表。</p>${writtenExamEntries(plans, favorites, targetMajor)}</div></li><li><span class="flow-node-no">14</span><div class="flow-node-body"><b>学院组织面试</b><p>时间、地点、批次由接收学院通知。两个志愿可能分批进行，面试时间不一致并不代表被漏掉。</p>${selfIntroductionGuide()}<p class="flow-note"><span>提醒</span>报名人数多于计划名额时，学院可按综合成绩筛选面试人选，面试比例不低于 1:1.2。</p></div></li></ol></div></div></div></div></article>
<article class="timeline-step phase-card expanded" id="phase-3" data-phase="3"><div class="step-marker">04</div><div class="step-content"><button class="step-toggle" type="button" aria-expanded="true" id="phase-toggle-3" aria-controls="phase-body-3" data-toggle-phase><span><span class="step-time">考核结束后至学校正式发文</span><strong>录取 · 公示</strong></span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button><p class="step-intro">志愿优先，择优录取；公示不是终点。</p><div class="step-details" id="phase-body-3" role="region" aria-labelledby="phase-toggle-3" aria-hidden="false"><div class="step-details-inner"><div class="step-details-body"><ol class="flow-nodes"><li><span class="flow-node-no">15</span><div class="flow-node-body"><b>志愿录取</b><p>按实施办法与当年细则，第一志愿依 Ⅰ → Ⅱ → Ⅲ 类顺序录取，同一类型按考核总分排序；第二志愿需有剩余名额，并按规定以面试成绩重新排序。</p><p class="flow-note"><span>提醒</span>第一志愿未录取、且第二志愿专业仍有空额时，才会进入第二志愿流程。</p></div></li><li><span class="flow-node-no">16</span><div class="flow-node-body"><b>拟定名单</b><p>教务处审核、报学校审批，形成拟转专业学生名单。</p></div></li><li><span class="flow-node-no">17</span><div class="flow-node-body"><b>学校公示</b><p>关注学校拟录取公示，核对姓名、转入专业等信息。对资格、成绩或结果有异议，在对应公示期内按公示提供的渠道实名反映。</p></div></li><li><span class="flow-node-no">18</span><div class="flow-node-body"><b>正式发文</b><p>公示无异议后，学校正式发文公布结果。这，才是最终依据。</p></div></li></ol></div></div></div></div></article>
<article class="timeline-step phase-card expanded" id="phase-4" data-phase="4"><div class="step-marker">05</div><div class="step-content"><button class="step-toggle" type="button" aria-expanded="true" id="phase-toggle-4" aria-controls="phase-body-4" data-toggle-phase><span><span class="step-time">正式批准后与新学期</span><strong>转入 · 衔接</strong></span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button><p class="step-intro">转过去只是开始，课程和年级才是真正的落地。</p><div class="step-details" id="phase-body-4" role="region" aria-labelledby="phase-toggle-4" aria-hidden="false"><div class="step-details-inner"><div class="step-details-body"><ol class="flow-nodes"><li><span class="flow-node-no">19</span><div class="flow-node-body"><b>办理转入手续</b><p>Ⅰ—Ⅲ类获正式批准后，按新学期安排到原学院领取转专业通知书，再到新学院报到；Ⅳ—Ⅴ类按各自批准通知规定的时限办理。</p></div></li><li><span class="flow-node-no">20</span><div class="flow-node-body"><b>课程替换与学分认定</b>${courseReplacementRules()}</div></li><li><span class="flow-node-no">21</span><div class="flow-node-body"><b>确认转入年级</b><p>由转入学院结合专业课程要求与本人学业情况确定。实际执行中，确实可能降一级。</p></div></li><li><span class="flow-node-no">22</span><div class="flow-node-body"><b>选课、补修与冲突处理</b><p>按适用培养方案和新班级推荐课表自行选课，优先核对先修基础、补修课程与时间冲突。如需免听 / 自修，按当学期通知申请，并向教学秘书和任课教师确认。</p></div></li></ol></div></div></div></div></article></div>
    <div class="branch-note"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v1"/></svg><p><strong>Ⅳ类、Ⅴ类申请需查看独立流程。</strong><br>复学、健康等特殊情形不套用普通暑期日程。<a href="#/sources">查看实施办法</a></p></div>
  </section>

  <aside class="flow-aside">
    <div class="stage-picker">
      <span class="eyebrow">从你的当前阶段开始</span>
      <h2>你现在走到哪一步了？</h2>
      <div class="stage-options"><button type="button" data-flow-stage="0" class="active" aria-pressed="true">刚有想法<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg></button><button type="button" data-flow-stage="1" class="" aria-pressed="false">准备报名</button><button type="button" data-flow-stage="2" class="" aria-pressed="false">等待考核</button><button type="button" data-flow-stage="4" class="" aria-pressed="false">已经转入</button></div>
      <label class="select-label" for="all-stages">也可以选择其他阶段</label>
      <select id="all-stages"><option value="0">1. 决策 · 准备</option><option value="1">2. 报名 · 审核</option><option value="2">3. 考核</option><option value="3">4. 录取 · 公示</option><option value="4">5. 转入 · 衔接</option></select>
    </div>

    <section class="action-panel">
      <span class="eyebrow">开始之前</span>
      <h2>先问自己三个问题</h2>
      <p>想清楚这三件事，再谈准备。</p>
      <ol class="question-list"><li><span>壹</span><div><b>我该不该转？</b><small>动机是否足够支撑一次重新选择</small></div></li><li><span>贰</span><div><b>我能不能转？</b><small>类型、名额、科目与资格是否匹配</small></div></li><li><span>叁</span><div><b>我要怎么准备？</b><small>课程差距、考试与面试如何补齐</small></div></li></ol>
      <a class="btn primary block" href="#phase-0" data-jump-phase="0">从第一步开始 <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5"/></svg></a>
    </section>

    <section class="quick-tools">
      <h3>随时可用的工具</h3>
      <a href="#/majors"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="M3 4h7a3 3 0 0 1 2 2 3 3 0 0 1 2-2h7v16h-7a3 3 0 0 0-2 2 3 3 0 0 0-2-2H3Z"/><path d="M12 6v16"/></svg><span>专业与课程<small>按学期查看专业课程</small></span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5"/></svg></a>
      <a href="#/compare"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4"/></svg><span>课程对比<small>提前了解转入后的学习成本</small></span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5"/></svg></a>
      <a href="#/sources"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="M5 2h9l5 5v15H5Z"/><path d="M14 2v6h5M8 12h8M8 16h6"/></svg><span>官方文件入口<small>重要信息，回到原文确认</small></span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5"/></svg></a>
    </section>
    <div class="quiet-note">具体日期以当年度正式通知为准。这里展示通用流程，不将往年日期作为当前截止时间。</div>
  </aside>
</div>
</div>`;
}

// Existing seven-stage records retain their IDs for saved progress and backups.
const phaseForStage = [0, 0, 0, 1, 2, 3, 4];
const stageForPhase = [0, 3, 4, 5, 6];

export function bindFlowSection(main, saved, persist) {
  const root = main.querySelector('.flow-route');
  const cards = [...root.querySelectorAll('.phase-card')];
  const overview = [...root.querySelectorAll('.route-overview [data-jump-phase]')];
  const choices = [...root.querySelectorAll('[data-flow-stage]')];
  const select = root.querySelector('#all-stages');
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function setExpanded(card, expanded) {
    const details = card.querySelector('.step-details');
    details.inert = !expanded;
    details.setAttribute('aria-hidden', String(!expanded));
    card.querySelector('.step-toggle').setAttribute('aria-expanded', String(expanded));
    card.classList.toggle('expanded', expanded);
  }
  function setCurrent(phase, save = false) {
    cards.forEach((card, i) => {
      card.classList.toggle('current', i === phase);
      card.classList.toggle('is-current', i === phase);
    });
    overview.forEach((link, i) => {
      link.classList.toggle('current', i === phase);
      if (i === phase) link.setAttribute('aria-current', 'step');
      else link.removeAttribute('aria-current');
    });
    choices.forEach(button => {
      const active = Number(button.dataset.flowStage) === phase;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
      button.querySelector('svg')?.remove();
      if (active) button.insertAdjacentHTML('beforeend', '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>');
    });
    select.value = String(phase);
    if (save && phaseForStage[saved.stage] !== phase) {
      saved.stage = stageForPhase[phase];
      persist();
    }
  }
  function openPhase(phase, scroll = true) {
    const card = cards[phase];
    if (!card) return;
    setExpanded(card, true);
    setCurrent(phase, true);
    if (scroll) card.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
  }
  cards.forEach(card => {
    card.querySelector('.step-toggle').onclick = () => setExpanded(card, !card.classList.contains('expanded'));
  });
  root.querySelectorAll('[data-jump-phase]').forEach(link => {
    link.onclick = event => { event.preventDefault(); openPhase(Number(link.dataset.jumpPhase)); };
  });
  choices.forEach(button => button.onclick = () => openPhase(Number(button.dataset.flowStage)));
  select.onchange = () => openPhase(Number(select.value));
  const prepare = main.querySelector('.quick-paths a[href^="#step-"]');
  if (prepare) prepare.onclick = event => { event.preventDefault(); openPhase(phaseForStage[saved.stage] ?? 0); };
  setCurrent(phaseForStage[saved.stage] ?? 0);
}

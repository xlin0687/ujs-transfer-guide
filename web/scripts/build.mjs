import { mkdir, readdir, readFile, writeFile, cp, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { adaptCurriculum } from './adapt-curriculum.mjs';
import { reviewSummary } from '../src/issue-review.js';
import { calculateCreditSummary } from '../src/credit-summary.js';
import { applyCurriculumCorrections } from './curriculum-corrections.mjs';
import { recalculateReferenceGaps } from './recalculate-reference-gaps.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const input = path.resolve(root, process.env.CURRICULA_DIR || '../pyfa_json');
const out = path.join(root, 'dist');
const localPdfs = path.resolve(root, '../培养方案');
const majorMeta = JSON.parse(await readFile(path.join(root, 'src', 'major-meta.json'), 'utf8'));
await mkdir(path.join(out, 'data', 'plans'), { recursive: true });
await cp(path.join(root, 'src'), out, { recursive: true });
const publicFiles = path.join(root, 'public', 'files');
if (await access(publicFiles).then(() => true, () => false)) {
  await cp(publicFiles, path.join(out, 'files'), { recursive: true });
}
await mkdir(path.join(out, 'pdfs'), { recursive: true });
const bundledPdfs = path.join(root, 'public', 'pdfs');
if (await access(bundledPdfs).then(() => true, () => false)) {
  await cp(bundledPdfs, path.join(out, 'pdfs'), { recursive: true });
}
const portableData = path.join(root, 'public', 'data');
async function refreshReferenceGaps(catalogData) {
  const reference=JSON.parse(await readFile(path.join(portableData,'downgrade-reference.json'),'utf8'));
  const {data,summary}=await recalculateReferenceGaps(reference,{
    catalog:catalogData,
    loadPlan:async id=>JSON.parse(await readFile(path.join(out,'data','plans',`${id}.json`),'utf8')),
  });
  const content=`${JSON.stringify(data,null,2)}\n`;
  await writeFile(path.join(out,'data','downgrade-reference.json'),content);
  await writeFile(path.join(portableData,'downgrade-reference.json'),content);
  console.log(`Recalculated ${summary.recomputedCount} reference gaps; ${summary.changedCount} changed; preserved ${summary.suppliedCount} supplied values.`);
}
if (!await access(input).then(() => true, () => false)) {
  await cp(portableData, path.join(out, 'data'), { recursive: true });
  await refreshReferenceGaps(JSON.parse(await readFile(path.join(out,'data','catalog.json'),'utf8')));
  console.log('Built portable site using bundled curriculum data.');
  process.exit(0);
}
const catalog = [];
const searchable = [];
const dataRevisions = new Set();
for (const file of (await readdir(input)).filter(f => f.endsWith('.json')).sort()) {
  // Preserve source courses and audit records; derive totals from course details.
  const d = JSON.parse((await readFile(path.join(input, file), 'utf8')).replace(/^\uFEFF/, ''));
  const p = d.plan;
  const id = `p-${createHash('sha256').update(file).digest('hex').slice(0, 12)}`;
  const previous = await readFile(path.join(portableData, 'plans', `${id}.json`), 'utf8').then(JSON.parse).catch(() => null);
  const plan = {
    id, name: p['专业名称'], code: p['专业代码'], track: p['培养类型或方向'] || '普通培养',
    college: majorMeta.colleges[id]?.college || '学院待补充',
    version: p['方案版本'], cohorts: p['适用入学年级'], duration: p['学制'], degree: p['授予学位'],
    credits: p['毕业学分'], subject: d.notes?.['学科门类'] || '其他',
    field: d.notes?.['专业类别'] || '', file: p['原始文件名'] || d.meta?.['原始文件名'],
    official: p['官方发布页'], attachment: p['附件地址'], vpn: p['官方发布页_WebVPN原文'],
    notes: d.notes, summary: d.credit_summary, issues: (d.issues || []).filter(issue=>issue['类型']!=='课程代码缺失'), groups: d.elective_groups || [],
    ...adaptCurriculum(d, id, previous),
  };
  const pdfFile = path.join(localPdfs, path.basename(plan.file || 'missing.pdf'));
  if (await access(pdfFile).then(() => true, () => false)) {
    plan.localPdf = `/pdfs/${id}.pdf`;
    await cp(pdfFile, path.join(out, 'pdfs', `${id}.pdf`));
  } else if (await access(path.join(out, 'pdfs', `${id}.pdf`)).then(() => true, () => false)) {
    plan.localPdf = `/pdfs/${id}.pdf`;
  }
  applyCurriculumCorrections(plan);
  plan.statedCredits = plan.credits;
  plan.creditSummary = calculateCreditSummary(plan);
  if (plan.creditSummary.total !== null) plan.credits = plan.creditSummary.total;
  const courses = plan.courses.filter(c => c.kind === '课程');
  dataRevisions.add(plan.dataRevision);
  catalog.push({ ...Object.fromEntries(['id','name','code','track','college','version','cohorts','duration','degree','credits','statedCredits','subject','field','official','attachment','vpn','file','localPdf'].map(k => [k, plan[k]])), creditBasis:'course-details', courseCount: courses.length, issueCount: plan.issues.length, reviewSummary: reviewSummary(plan) });
  searchable.push(...courses.map(c => ({ ...Object.fromEntries(['id','recordId','code','name','credits','hours','semester','nature','category','page','direction'].map(k => [k, c[k]])), planId: id, planName: plan.name, track: plan.track })));
  await writeFile(path.join(out, 'data', 'plans', `${id}.json`), JSON.stringify(plan));
}
await writeFile(path.join(out, 'data', 'catalog.json'), JSON.stringify({ plans: catalog, courseCount: searchable.length, version: '2024', dataRevision:[...dataRevisions].sort().join(' / '), schemaVersion:2, source: '用户提供并完成结构复核的培养方案转换数据', popular:majorMeta.popular,popularitySource:majorMeta.popularitySource,transferResultsSource:majorMeta.transferResultsSource }));
await writeFile(path.join(out, 'data', 'courses.json'), JSON.stringify(searchable));
await refreshReferenceGaps({plans:catalog});
await mkdir(portableData, { recursive: true });
await cp(path.join(out, 'data'), portableData, { recursive: true });
await cp(path.join(out, 'pdfs'), bundledPdfs, { recursive: true });
console.log(`Built ${catalog.length} plans and ${searchable.length} course records → ${out}`);

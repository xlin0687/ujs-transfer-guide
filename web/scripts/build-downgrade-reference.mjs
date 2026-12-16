import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { recalculateReferenceGaps } from './recalculate-reference-gaps.mjs';

// 原始名单和核算审计仅在本地读取；部署时只需 public/data 下的脱敏结果。
// node web/scripts/build-downgrade-reference.mjs [credit-gaps.json] [cases.json]
const root = fileURLToPath(new URL('../../', import.meta.url));
const defaultGapPath = path.join(root, 'tmp/transfer-cases-20261021/credit-gaps.json');
const defaultCasePath = path.join(root, 'tmp/transfer-cases-20261021/cases.json');
const catalogPath = path.join(root, 'web/public/data/catalog.json');
const outputPath = path.join(root, 'web/public/data/downgrade-reference.json');

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log('用法：node web/scripts/build-downgrade-reference.mjs [credit-gaps.json] [cases.json]\n省略路径时读取本地 tmp/transfer-cases-20261021 下的两个源文件。\n只发布 web/public/data/downgrade-reference.json，原始名单无需放入部署包。');
  process.exit(0);
}
if (args.length > 2) throw new Error('仅接受两个可选位置参数：学分差 JSON 路径、降级名单 JSON 路径。');

async function readJson(filename, label) {
  try {
    return JSON.parse(await fs.readFile(filename, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(`${label}不存在：${filename}\n请提供本地源文件路径：node web/scripts/build-downgrade-reference.mjs <credit-gaps.json> <cases.json>。\n这些源文件不随网站部署；现有公开数据不会被覆盖。`);
    }
    throw new Error(`${label}读取失败：${error.message}`);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const [gaps, sourceCases, catalog] = await Promise.all([
  readJson(path.resolve(args[0] || defaultGapPath), '学分差源文件'),
  readJson(path.resolve(args[1] || defaultCasePath), '降级名单源文件'),
  readJson(catalogPath, '网站培养方案目录'),
]);
assert(Array.isArray(gaps.rows), '学分差源文件必须包含 rows 数组。');
assert(Array.isArray(sourceCases.cases), '降级名单源文件必须包含 cases 数组。');
assert(Array.isArray(catalog.plans), '网站培养方案目录必须包含 plans 数组。');
assert(gaps.version === '2024版' && gaps.revision === 'v5', '当前公开数据口径要求2024版、v5核算源；请先核实新版口径再更新说明。');
assert(catalog.dataRevision === gaps.revision, '学分差源文件与网站培养方案目录的数据修订版本不一致。');

const planById = new Map(catalog.plans.map(plan => [plan.id, plan]));
const caseByKey = new Map();
for (const record of sourceCases.cases) {
  const key = `${record.year}:${record.serial}`;
  assert(!caseByKey.has(key), `原始名单存在重复的年度与序号：${key}`);
  caseByKey.set(key, record);
}

const pairKey = row => JSON.stringify([row.year, row.originalMajor, row.targetMajor]);
const pairKeys = new Set();
const rows = [];
for (const row of gaps.rows) {
  assert(Number.isInteger(row.year) && typeof row.originalMajor === 'string' && typeof row.targetMajor === 'string', '学分差源文件含无效年度或专业名称。');
  const key = pairKey(row);
  assert(!pairKeys.has(key), `同年相同转向未去重：${key}`);
  pairKeys.add(key);
  assert(Array.isArray(row.cases) && row.cases.length > 0, `转向缺少名单来源映射：${key}`);
  const matchingCases = row.cases.map(reference => {
    const record = caseByKey.get(`${row.year}:${reference.serial}`);
    assert(record, `无法找到名单来源：${row.year}:${reference.serial}`);
    assert(record.originalMajor === row.originalMajor && record.targetMajor === row.targetMajor, `名单来源与转向不一致：${row.year}:${reference.serial}`);
    assert(Number.isInteger(record.originalGrade) && record.originalGrade < record.targetGrade, `名单来源不符合降级年级差规则：${row.year}:${reference.serial}`);
    return record;
  });
  if (row.gap === null || row.gap === undefined) continue;
  assert(typeof row.gap === 'number' && Number.isFinite(row.gap) && row.gap >= 0, `无效学分差：${key}`);
  const provenance = row.method === '网站课程对比' ? 'website' : row.method === '用户提供的已处理表' ? 'supplied' : null;
  assert(provenance, `未知核算来源：${key}`);
  const targetPlan = planById.get(row.targetId);
  assert(targetPlan, `转入方案未收录：${key}`);
  if (row.sourceId) assert(planById.has(row.sourceId), `原专业方案未收录：${key}`);
  if (provenance === 'website') assert(row.sourceId, `网站核算记录缺原专业方案：${key}`);
  // 严格白名单：不把姓名、学号、名单序号、PDF页码或本地审计信息带入公开文件。
  rows.push({
    year: row.year,
    originalMajor: row.originalMajor,
    targetMajor: row.targetMajor,
    gap: row.gap,
    originalPlanId: row.sourceId || null,
    targetPlanId: row.targetId,
    targetCollege: targetPlan.college,
    firstYearComparable: matchingCases.some(record => record.originalGrade === row.year - 1),
    provenance,
  });
}
rows.sort((a, b) => b.year - a.year || a.originalMajor.localeCompare(b.originalMajor, 'zh-CN') || a.targetMajor.localeCompare(b.targetMajor, 'zh-CN'));

const years = [...new Set(gaps.rows.map(row => row.year))].sort((a, b) => a - b);
const recentYears = years.slice(-2);
const countProvenance = group => ({
  website: group.filter(row => row.provenance === 'website').length,
  supplied: group.filter(row => row.provenance === 'supplied').length,
});
const annual = years.map(year => {
  const group = rows.filter(row => row.year === year);
  const inputPairCount = gaps.rows.filter(row => row.year === year).length;
  return {
    year,
    inputPairCount,
    rowCount: group.length,
    excludedMissingPlanCount: inputPairCount - group.length,
    firstYearComparableCount: group.filter(row => row.firstYearComparable).length,
    provenanceCounts: countProvenance(group),
  };
});
const output = {
  schemaVersion: 1,
  meta: {
    years,
    rowCount: rows.length,
    inputPairCount: gaps.rows.length,
    inputCaseCount: sourceCases.cases.length,
    excludedMissingPlanCount: gaps.rows.length - rows.length,
    firstYearComparableCount: rows.filter(row => row.firstYearComparable).length,
    recentYears,
    recentFirstYearComparableCount: rows.filter(row => recentYears.includes(row.year) && row.firstYearComparable).length,
    provenanceCounts: countProvenance(rows),
    version: gaps.version,
    revision: gaps.revision,
    scope: '第一学年（第1—2学期）转入专业未直接对应的必修学分，包含待确认项',
    deduplication: '同一年、同原专业、同转入专业合并；行数为转向组合数，不是人数',
    comparability: 'firstYearComparable 表示该转向至少存在一条原年级为名单年份减1的降级案例',
    caveats: [
      '除标记为用户原表的记录外，均按网站2024版培养方案v5统一回算；学分差不是当年学院实际认定的补修学分。',
      '仅收录已识别的降级案例，缺少同口径未降级样本，不能据此推导学院降级线或不降级界限。',
      '旧年份与培养方案不一致的记录仅供历史查询，近期且第一学年可比的案例优先参考。',
      '仅收录学分差不少于19学分的历史转向，此筛选条件不是学院降级线。',
      '缺少原专业或转入专业方案且没有可用核算值的组合未公开展示，排除数计入统计；沿用用户原表的记录单独标明来源。',
    ],
    provenanceLabels: { website: '网站课程对比', supplied: '沿用用户已处理表' },
    annual,
  },
  rows,
};
assert(annual.reduce((sum, item) => sum + item.rowCount, 0) === rows.length, '年度数量与公开记录总数不一致。');
assert(annual.reduce((sum, item) => sum + item.excludedMissingPlanCount, 0) === output.meta.excludedMissingPlanCount, '年度缺方案数量与总数不一致。');
await fs.mkdir(path.dirname(outputPath), { recursive: true });
const {data:recalculated,summary}=await recalculateReferenceGaps(output,{
  catalog,
  loadPlan:async id=>readJson(path.join(root,'web/public/data/plans',`${id}.json`),'培养方案'),
});
await fs.writeFile(outputPath, `${JSON.stringify(recalculated, null, 2)}\n`, 'utf8');
console.log(JSON.stringify({
  output: path.relative(root, outputPath).replaceAll('\\', '/'),
  rowCount: recalculated.meta.rowCount,
  excludedMissingPlanCount: recalculated.meta.excludedMissingPlanCount,
  excludedBelowMinimumCount: recalculated.meta.excludedBelowMinimumCount,
  firstYearComparableCount: recalculated.meta.firstYearComparableCount,
  recentFirstYearComparableCount: recalculated.meta.recentFirstYearComparableCount,
  provenanceCounts: recalculated.meta.provenanceCounts,
  zeroGapCount: recalculated.rows.filter(row => row.gap === 0).length,
  recalculation:{recomputedCount:summary.recomputedCount,changedCount:summary.changedCount,suppliedCount:summary.suppliedCount},
  annual:recalculated.meta.annual,
}, null, 2));

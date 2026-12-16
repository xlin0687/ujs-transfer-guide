import { access, readdir, readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { visibleCatalog } from '../src/plan-visibility.js';

// Inventory only: no builds, archives, copies, removals or external API calls.
const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.dirname(web);
const exists = file => access(file).then(() => true, () => false);
const relative = file => path.relative(root, file).split(path.sep).join('/');
const checks = [], warnings = [];
function check(name, passed, detail) { checks.push({ name, passed: Boolean(passed), detail }); }
async function filesAt(dir) {
  if (!await exists(dir)) return [];
  const entries = await readdir(dir, { withFileTypes: true });
  const lists = await Promise.all(entries.map(entry => entry.isDirectory() ? filesAt(path.join(dir, entry.name)) : entry.isFile() ? [path.join(dir, entry.name)] : []));
  return lists.flat();
}
const json = async file => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
const digest = async file => createHash('sha256').update(await readFile(file)).digest('hex');
function versionCommand(args) {
  const result = spawnSync('docker', args, { encoding: 'utf8', windowsHide: true, timeout: 10000 });
  return result.status === 0 ? result.stdout.trim() : null;
}

for (const file of ['Dockerfile', 'compose.yaml', '.dockerignore', '.env.example', 'pyfa_json', 'web/package.json', 'web/server.mjs', 'web/src/index.html', 'web/src/prompts.js', 'web/src/ask-context.js', 'web/internal/assistant-knowledge.mjs', 'web/internal/knowledge/关于降转-2.md', 'web/scripts/build.mjs', 'web/public/data/catalog.json', 'web/public/data/courses.json', 'web/public/files/physics-lab-transfer-2026.docx']) {
  check(`必需文件：${file}`, await exists(path.join(root, file)), file);
}
const packageInfo = await json(path.join(web, 'package.json'));
check('Node.js 满足最低版本', Number(process.versions.node.split('.')[0]) >= 22, process.version);
const dependencies = Object.keys({ ...packageInfo.dependencies, ...packageInfo.optionalDependencies });
check('运行时无需额外 npm 依赖', dependencies.length === 0, dependencies);

const sourceFiles = await filesAt(path.join(web, 'src'));
const moduleFiles = [...sourceFiles.filter(f => f.endsWith('.js')), ...(await filesAt(path.join(web, 'internal'))).filter(f => f.endsWith('.mjs')), path.join(web, 'server.mjs'), ...(await filesAt(path.join(web, 'scripts'))).filter(f => f.endsWith('.mjs'))];
const missingImports = [];
for (const file of moduleFiles) {
  const text = await readFile(file, 'utf8');
  for (const match of text.matchAll(/\b(?:import|export)\s+(?:[^'";]+?\s+from\s*)?['"](\.[^'"]+)['"]/g)) {
    if (!await exists(path.resolve(path.dirname(file), match[1]))) missingImports.push({ file: relative(file), dependency: match[1] });
  }
}
check('源码相对模块引用完整', missingImports.length === 0, missingImports);
const index = await readFile(path.join(web, 'src/index.html'), 'utf8');
const missingAssets = [];
for (const match of index.matchAll(/(?:src|href)=["'](\.\/[^"']+)["']/g)) {
  if (!await exists(path.join(web, 'src', match[1].split(/[?#]/)[0]))) missingAssets.push(match[1]);
}
check('首页引用的本地资源完整', missingAssets.length === 0, missingAssets);

const bundledCatalog = await json(path.join(web, 'public/data/catalog.json'));
const missingPlans = [], missingPdfs = [];
for (const plan of bundledCatalog.plans) {
  if (!await exists(path.join(web, 'public/data/plans', `${plan.id}.json`))) missingPlans.push(plan.id);
  if (!/^\/pdfs\/p-[a-f0-9]{12}\.pdf$/.test(plan.localPdf || '') || !await exists(path.join(web, 'public', plan.localPdf.slice(1)))) missingPdfs.push(plan.id);
}
check('随源码附带的培养方案数据完整', missingPlans.length === 0, missingPlans);
check('随源码附带的培养方案 PDF 完整', missingPdfs.length === 0, missingPdfs);
const rawJsonFiles = (await filesAt(path.join(root, 'pyfa_json'))).filter(f => f.endsWith('.json'));
check('原始结构化方案数量与数据目录一致', rawJsonFiles.length === bundledCatalog.plans.length, { raw: rawJsonFiles.length, bundled: bundledCatalog.plans.length });

const publicFiles = await filesAt(path.join(web, 'public'));
const privatePattern = /(?:^|\/)\.env(?:\.|$)|\.(?:pem|key|p12|pfx|jks)$/i;
check('公开资源不含环境配置或私钥文件', !publicFiles.some(file => privatePattern.test(relative(file))), publicFiles.filter(file => privatePattern.test(relative(file))).map(relative));
const dockerIgnore = await readFile(path.join(root, '.dockerignore'), 'utf8');
const requiredIgnores = ['**/.git', '**/.openai', '**/.env', '**/.env.*', '!**/.env.example', 'web/dist', 'web/test-results', 'tmp', 'pyfa_json_v1_backup', 'outputs'];
const ignoreLines = new Set(dockerIgnore.split(/\r?\n/).map(line => line.trim()));
check('Docker 上下文排除开发记录与真实配置', requiredIgnores.every(line => ignoreLines.has(line)), requiredIgnores.filter(line => !ignoreLines.has(line)));

const distFiles = (await filesAt(path.join(web, 'dist'))).filter(file => privatePattern.test(relative(file)));
check('当前静态构建不含环境配置或私钥文件', distFiles.length === 0, distFiles.map(relative));
const srcTop = new Set(sourceFiles.filter(file => path.dirname(file) === path.join(web, 'src')).map(file => path.basename(file)));
const distTop = await readdir(path.join(web, 'dist'), { withFileTypes: true }).catch(() => []);
const staleBuildFiles = distTop.filter(entry => entry.isFile() && !srcTop.has(entry.name)).map(entry => entry.name);
if (staleBuildFiles.length) warnings.push({ code: 'STALE_LOCAL_DIST', message: '当前预览构建有旧文件。交付源码不带 web/dist；Docker 会在干净镜像内重建。', files: staleBuildFiles });
const outOfDateSource = [];
for (const file of sourceFiles) {
  const built = path.join(web, 'dist', path.relative(path.join(web, 'src'), file));
  if (!await exists(built) || await digest(file) !== await digest(built)) outOfDateSource.push(relative(file));
}
if (outOfDateSource.length) warnings.push({ code: 'PREVIEW_NEEDS_REBUILD', message: '本地预览构建与源码不一致；本次不重建，正式交付由 Docker 构建源码。', files: outOfDateSource });

const sourceSelection = ['Dockerfile', 'compose.yaml', '.dockerignore', '.gitignore', '.env.example', 'README.md', '主题赛要求.md', 'docs/packaging-preparation.md', 'docs/docker-delivery.md', 'scripts/package_docker.py', 'pyfa_json', 'web/package.json', 'web/server.mjs', 'web/README.md', 'web/.env.example', 'web/.gitignore', 'web/src', 'web/internal', 'web/scripts', 'web/tests', 'web/public'];
let selectedFiles = [], selectedBytes = 0;
for (const selection of sourceSelection) {
  const full = path.join(root, selection);
  if (!await exists(full)) continue;
  const info = await stat(full);
  const files = info.isDirectory() ? await filesAt(full) : [full];
  selectedFiles.push(...files);
  for (const file of files) selectedBytes += (await stat(file)).size;
}
check('建议交付文件清单不含真实配置和私钥', !selectedFiles.some(file => privatePattern.test(relative(file)) && !file.endsWith('.env.example')), []);
const dockerVersion = versionCommand(['--version']);
const composeVersion = versionCommand(['compose', 'version']);
if (!dockerVersion || !composeVersion) warnings.push({ code: 'DOCKER_NOT_AVAILABLE', message: '当前环境未检测到可用的 Docker / Compose；尚未验证镜像构建与容器启动。' });
const localConfiguration = { rootEnvPresent: await exists(path.join(root, '.env')), webEnvPresent: await exists(path.join(web, '.env')) };
if (localConfiguration.webEnvPresent && !localConfiguration.rootEnvPresent) warnings.push({ code: 'COMPOSE_ENV_NOT_CONFIGURED', message: '现有本地配置位于 web/.env，根目录 Compose 不会自动读取它。目标环境需使用根目录 .env；交付只带空白模板。' });

const report = {
  checkedAt: new Date().toISOString(),
  mode: 'preparation-only',
  performed: { built: false, archived: false, imageExported: false, deployed: false, modelCalled: false },
  readyForSourcePackaging: checks.every(item => item.passed),
  containerBuildVerified: false,
  environment: { node: process.version, docker: dockerVersion, compose: composeVersion },
  content: { sourcePlans: bundledCatalog.plans.length, visiblePlans: visibleCatalog(bundledCatalog).plans.length, courseRecords: bundledCatalog.courseCount, publicPdfs: publicFiles.filter(file => file.endsWith('.pdf')).length, sourcePackageFiles: selectedFiles.length, sourcePackageMiB: Math.round(selectedBytes / 1024 / 1024 * 100) / 100 },
  localConfiguration, sourceSelection, checks, warnings,
};
if (process.argv.includes('--json')) console.log(JSON.stringify(report, null, 2));
else {
  console.log('打包准备检查（只读，不构建、不压缩、不调用模型）');
  for (const item of checks) console.log(`${item.passed ? 'PASS' : 'FAIL'} ${item.name}`);
  console.log(`建议源码交付范围：${report.content.sourcePackageFiles} 个文件，约 ${report.content.sourcePackageMiB} MiB（未压缩，不含另行提交的作品材料）。`);
  for (const warning of warnings) console.log(`待正式打包时处理：${warning.message}`);
  console.log('镜像构建与容器启动：本次未执行。');
}
if (!report.readyForSourcePackaging) process.exitCode = 1;

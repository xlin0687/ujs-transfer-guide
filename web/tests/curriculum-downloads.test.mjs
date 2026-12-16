import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { curriculumSourcePage, curriculumDownloadLinks } from '../src/curriculum-downloads.js';
import { visibleCatalog } from '../src/plan-visibility.js';
import { pdfDownloadLink } from '../src/ui.js';

const catalog = JSON.parse(await readFile(new URL('../public/data/catalog.json', import.meta.url), 'utf8'));
const attachmentParameters = url => [...new URL(url).searchParams.entries()].sort(([a], [b]) => a.localeCompare(b));

test('all 94 original PDF filenames have exactly one immutable WebVPN download mapping', () => {
  const filenames = catalog.plans.map(plan => plan.file);
  const downloads = Object.entries(curriculumDownloadLinks);
  assert.equal(catalog.plans.length, 94);
  assert.equal(downloads.length, 94);
  assert.equal(new Set(filenames).size, 94);
  assert.deepEqual(Object.keys(curriculumDownloadLinks).sort(), [...filenames].sort());
  assert.equal(new Set(Object.values(curriculumDownloadLinks)).size, 94);
  assert.equal(Object.isFrozen(curriculumDownloadLinks), true);
  for (const filename of filenames) {
    assert.match(filename, /培养方案（2024版）\.pdf$/);
    assert.equal(typeof curriculumDownloadLinks[filename], 'string');
  }
});

test('every download retains the complete WebVPN proxy and the corresponding original attachment parameters', () => {
  const source = new URL(curriculumSourcePage);
  assert.equal(source.origin, 'https://webvpn.ujs.edu.cn');
  assert.match(source.pathname, /^\/https\/[a-f0-9]+\/content\.jsp$/);
  assert.equal(source.searchParams.get('wbnewsid'), '24631');
  const proxyPrefix = source.pathname.slice(0, source.pathname.lastIndexOf('/'));
  const fileIds = new Set();
  for (const plan of catalog.plans) {
    const url = new URL(curriculumDownloadLinks[plan.file]);
    const original = new URL(plan.attachment);
    assert.equal(url.origin, 'https://webvpn.ujs.edu.cn', plan.file);
    assert.equal(url.username, '', plan.file);
    assert.equal(url.password, '', plan.file);
    assert.equal(url.hash, '', plan.file);
    assert.equal(url.pathname, `${proxyPrefix}${original.pathname}`, plan.file);
    assert.ok(url.pathname.endsWith('/system/_content/download.jsp'), plan.file);
    assert.deepEqual([...url.searchParams.keys()].sort(), ['owner', 'urltype', 'wbfileid'], plan.file);
    assert.equal(url.searchParams.get('urltype'), 'news.DownloadAttachUrl', plan.file);
    assert.deepEqual(attachmentParameters(url), attachmentParameters(original), plan.file);
    assert.match(url.searchParams.get('wbfileid'), /^[A-F0-9]{32}$/, plan.file);
    fileIds.add(url.searchParams.get('wbfileid'));
  }
  assert.equal(fileIds.size, 94);
});

test('ordinary and second-degree programs with identical names use their own attachments', () => {
  for (const name of ['公共事业管理', '计算机科学与技术']) {
    const ordinary = catalog.plans.find(plan => plan.name === name && plan.track === '普通培养');
    const secondDegree = catalog.plans.find(plan => plan.name === name && plan.track === '第二学士学位');
    assert.ok(ordinary, name);
    assert.ok(secondDegree, name);
    assert.notEqual(ordinary.file, secondDegree.file, name);
    const ordinaryUrl = curriculumDownloadLinks[ordinary.file];
    const secondDegreeUrl = curriculumDownloadLinks[secondDegree.file];
    assert.notEqual(ordinaryUrl, secondDegreeUrl, name);
    assert.equal(new URL(ordinaryUrl).searchParams.get('wbfileid'), new URL(ordinary.attachment).searchParams.get('wbfileid'), name);
    assert.equal(new URL(secondDegreeUrl).searchParams.get('wbfileid'), new URL(secondDegree.attachment).searchParams.get('wbfileid'), name);
  }
});

test('each rendered download entry preserves its local PDF and points to its own school attachment', () => {
  for (const plan of catalog.plans) {
    const html = pdfDownloadLink(plan);
    const links = [...html.matchAll(/<a\b([^>]*)>/g)].map(([, attributes]) => attributes);
    assert.equal(links.length, 2, plan.file);
    const href = attributes => attributes.match(/\bhref="([^"]*)"/)?.[1].replaceAll('&amp;', '&');
    assert.equal(href(links[0]), plan.localPdf, plan.file);
    assert.match(links[0], /\bdownload="/);
    assert.equal(href(links[1]), curriculumDownloadLinks[plan.file], plan.file);
    assert.match(links[1], /\btarget="_blank"/);
    assert.match(links[1], /\brel="noopener noreferrer"/);
    assert.doesNotMatch(links[1], /\bdownload(?:=|\s|$)/);
    assert.match(html, /需登录学校 WebVPN/);
  }
  const unknown = pdfDownloadLink({ file: '未知培养方案.pdf', localPdf: '/pdfs/p-012345abcdef.pdf' });
  assert.equal([...unknown.matchAll(/<a\b/g)].length, 1);
  assert.doesNotMatch(unknown, /webvpn|plan-download-school/);
});

test('matching links by the public catalog keeps the existing 89-program visibility rules', () => {
  const before = JSON.stringify(catalog);
  const publicPlans = visibleCatalog(catalog).plans;
  const publicDownloads = publicPlans.map(plan => ({ id: plan.id, url: curriculumDownloadLinks[plan.file] }));
  assert.equal(publicDownloads.length, 89);
  assert.equal(new Set(publicDownloads.map(plan => plan.id)).size, 89);
  assert.ok(publicDownloads.every(plan => plan.url));
  const publicIds = new Set(publicDownloads.map(plan => plan.id));
  const hidden = catalog.plans.filter(plan => !publicIds.has(plan.id));
  assert.equal(hidden.length, 5);
  assert.deepEqual(hidden.map(plan => plan.track).sort(), ['卓越', '吴仲华班', '拔尖计划', '第二学士学位', '第二学士学位'].sort());
  assert.ok(hidden.every(plan => curriculumDownloadLinks[plan.file]));
  assert.equal(JSON.stringify(catalog), before);
});

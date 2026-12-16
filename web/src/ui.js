import { curriculumDownloadLinks } from './curriculum-downloads.js';

export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const num = value => typeof value === 'number' ? String(value) : value == null ? '—' : esc(value);
export function icon(name, size = 20) {
  const paths = {
    search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
    arrow:'<path d="M5 12h14m-5-5 5 5-5 5"/>',
    book:'<path d="M3 4h7a3 3 0 0 1 2 2 3 3 0 0 1 2-2h7v16h-7a3 3 0 0 0-2 2 3 3 0 0 0-2-2H3Z"/><path d="M12 6v16"/>',
    compare:'<path d="M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4"/>',
    file:'<path d="M5 2h9l5 5v15H5Z"/><path d="M14 2v6h5M8 12h8M8 16h6"/>',
    download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
    check:'<path d="m5 12 4 4L19 6"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    bookmark:'<path d="M6 3h12v18l-6-4-6 4Z"/>',
    down:'<path d="m6 9 6 6 6-6"/>',
    info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v1"/>',
    external:'<path d="M14 3h7v7m0-7L10 14M10 3H3v18h18v-7"/>',
    grid:'<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${paths[name] || paths.file}</svg>`;
}
export function external(url, label, className = 'text-link') {
  if (!/^https?:\/\//i.test(url || '')) return `<span class="muted">暂无公开地址</span>`;
  return `<a class="${className}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ${icon('external',14)}</a>`;
}
export function sourceLink(source) {
  if (source.url === '/files/physics-lab-transfer-2026.docx') {
    return `<a class="text-link" href="${source.url}" download="${esc(source.title)}.docx">${esc(source.title)}（原文件） ${icon('download',14)}</a>`;
  }
  return external(source.url, source.title);
}
export function pdfDownloadLink(plan, label = '下载') {
  const local = /^\/pdfs\/p-[a-f0-9]{12}\.pdf$/.test(plan.localPdf || '')
    ? `<a class="text-link" href="${esc(plan.localPdf)}" download="${esc(plan.file || '培养方案.pdf')}">${esc(label)} ${icon('file',14)}</a>`
    : external(plan.attachment, label);
  const vpn = Object.hasOwn(curriculumDownloadLinks, plan.file) ? curriculumDownloadLinks[plan.file] : null;
  if (!vpn) return local;
  return `<div class="plan-download-actions">${local}<div class="plan-download-school">${external(vpn, '学校原文下载（WebVPN）')}<small>需登录学校 WebVPN</small></div></div>`;
}
export function pdfPageLink(url, page) {
  const label = `PDF 第 ${page} 页`;
  if (!Number.isInteger(page) || page < 1) return esc(label);
  const href = `${String(url || '').split('#')[0]}#page=${page}`;
  if (/^\/pdfs\/p-[a-f0-9]{12}\.pdf#page=\d+$/.test(href)) {
    const localUrl = typeof location === 'undefined' ? href : new URL(href, location.href).href;
    return `<a class="text-link" href="${esc(localUrl)}" target="_blank" rel="noopener noreferrer">${esc(label)} ${icon('external',14)}</a>`;
  }
  return url ? external(href, label) : esc(label);
}
export const empty = (title, description) => `<div class="empty">${icon('search',30)}<h3>${esc(title)}</h3><p>${esc(description)}</p></div>`;
export const loading = text => `<div class="loading" role="status">${esc(text)}</div>`;
export function faqItem(faq) {
  return `<details class="faq-item"><summary>${esc(faq.q)}${icon('down',17)}</summary><div><p>${esc(faq.a)}</p>${faq.source ? `<p class="source-line">官方依据：${esc(faq.source)}</p>` : ''}${faq.href ? /^https?:/.test(faq.href) ? external(faq.href, faq.link) : `<a class="text-link" href="${esc(faq.href)}">${esc(faq.link)} ${icon('arrow',14)}</a>` : ''}</div></details>`;
}

// 轻量渲染模型回答：先转义再处理加粗与列表，不接受原始 HTML，避免注入。
export function formatAnswer(text) {
  const blocks = [];
  let list = null;
  for (const raw of String(text || '').split('\n')) {
    const line = esc(raw);
    const item = line.match(/^\s*(?:[-*]|\d+[.、])\s+(.*)$/);
    if (item && item[1].trim()) {
      if (!list) { list = []; blocks.push({ type: 'list', items: list }); }
      list.push(item[1]);
      continue;
    }
    list = null;
    if (line.trim()) blocks.push({ type: 'p', text: line });
  }
  const bold = value => value.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  return blocks.map(block => block.type === 'list'
    ? `<ul>${block.items.map(item => `<li>${bold(item)}</li>`).join('')}</ul>`
    : `<p>${bold(block.text)}</p>`).join('');
}

export const courseCodeText = course => course.code || '';

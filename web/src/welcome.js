import { icon } from './ui.js';

const seenKey = 'zhuanxiang-welcome-v1';
function hasSeen() {
  for (const name of ['localStorage', 'sessionStorage']) {
    try { if (window[name].getItem(seenKey) === '1') return true; } catch {}
  }
  return false;
}
function remember() {
  for (const name of ['localStorage', 'sessionStorage']) {
    try { window[name].setItem(seenKey, '1'); return; } catch {}
  }
}

export function initWelcome({ getMajor }) {
  const dialog = document.querySelector('#welcome-dialog');
  const choose = document.querySelector('#welcome-choose-major');
  const openButton = document.querySelector('#announcement-open');
  document.querySelector('#welcome-major-icon').innerHTML = icon('book', 23);
  function open() {
    if (dialog.open) return;
    const major = getMajor();
    document.querySelector('#welcome-major-title').textContent = major ? `我的专业：${major}` : '先选择你现在就读的专业';
    document.querySelector('#welcome-major-description').textContent = major
      ? '课程对比时会自动带入，也可以随时从顶部更改。'
      : '点击底部「选择我的专业」，之后也可以随时从顶部更改。';
    choose.querySelector('span').textContent = major ? '更改我的专业' : '选择我的专业';
    dialog.showModal();
    dialog.querySelector('.welcome-scroll').scrollTop = 0;
    document.querySelector('#welcome-title').focus({ preventScroll: true });
    openButton.setAttribute('aria-expanded', 'true');
  }
  openButton.disabled = false;
  openButton.onclick = open;
  choose.insertAdjacentHTML('beforeend', icon('arrow', 16));
  choose.onclick = () => {
    dialog.close();
    document.querySelector('#my-major-open').click();
  };
  document.querySelector('#welcome-close').onclick = () => dialog.close();
  document.querySelector('#welcome-skip').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    remember();
    openButton.setAttribute('aria-expanded', 'false');
  });
  dialog.querySelectorAll('a[href^="#/"]').forEach(link => link.addEventListener('click', () => dialog.close()));
  document.querySelector('#welcome-open-assistant').onclick = () => {
    dialog.close();
    document.querySelector('#assistant-launch').click();
  };
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  if (!hasSeen()) open();
}

const key = 'zhuanxiang-glass-theme';
const buttons = [...document.querySelectorAll('[data-theme-choice]')];
function apply(theme, persist = false) {
  document.documentElement.dataset.theme = theme;
  buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.themeChoice === theme)));
  document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#0b1322' : '#f5f8fc';
  if (persist) { try { localStorage.setItem(key, theme); } catch {} }
}
apply(document.documentElement.dataset.theme || 'light');
buttons.forEach(button => button.addEventListener('click', () => apply(button.dataset.themeChoice, true)));
window.addEventListener('storage', event => {
  if (event.key === key && ['dark', 'light'].includes(event.newValue)) apply(event.newValue);
});

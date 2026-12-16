const storageKey = 'zhuanxiang-home-position-v1';
const anchorSelectors = ['.flow-nodes>li', '.phase-card', '.flow-intro', '.quick-paths', '.route-overview', '.home-features', '.transfer-category-columns li'];
const finite = value => typeof value === 'number' && Number.isFinite(value);

export function normalizeHomePosition(value) {
  if (!value || !finite(value.y) || value.y < 0 || value.y > 10_000_000) return null;
  const result = { y: value.y, expanded: null, details: [], anchor: null };
  if (Array.isArray(value.expanded) && value.expanded.length === 5 && value.expanded.every(x => typeof x === 'boolean')) result.expanded = value.expanded;
  if (Array.isArray(value.details)) result.details = value.details.filter(x => x && typeof x.id === 'string' && /^[a-z][a-z0-9-]{0,79}$/i.test(x.id) && typeof x.open === 'boolean').slice(0, 20);
  const anchor = value.anchor;
  if (anchor && Number.isInteger(anchor.kind) && anchor.kind >= 0 && anchor.kind < anchorSelectors.length && Number.isInteger(anchor.index) && anchor.index >= 0 && anchor.index < 500 && finite(anchor.top) && Math.abs(anchor.top) < 100_000) result.anchor = { kind: anchor.kind, index: anchor.index, top: anchor.top };
  return result;
}

export function createHomePosition(main) {
  let position = null, active = false, restoring = false, generation = 0, timer;
  try { position = normalizeHomePosition(JSON.parse(localStorage.getItem(storageKey))); } catch { /* In-memory position still works without browser storage. */ }
  try { window.history.scrollRestoration = 'manual'; } catch { /* Older browsers can still use the route's explicit position. */ }

  function capture() {
    if (!active || restoring || !main.querySelector('.flow-route')) return;
    let anchor = null, distance = Infinity;
    const reference = (document.querySelector('.header')?.getBoundingClientRect().bottom || 0) + 12;
    anchorSelectors.forEach((selector, kind) => {
      main.querySelectorAll(selector).forEach((element, index) => {
        const rect = element.getBoundingClientRect();
        if (!rect.height || rect.bottom <= reference || rect.top >= innerHeight) return;
        const next = Math.abs(rect.top - reference);
        if (next < distance) { distance = next; anchor = { kind, index, top: rect.top }; }
      });
    });
    position = {
      y: Math.max(0, window.scrollY),
      expanded: [...main.querySelectorAll('.phase-card')].map(card => card.classList.contains('expanded')),
      details: [...main.querySelectorAll('details[id]')].map(details => ({ id: details.id, open: details.open })),
      anchor,
    };
    try { localStorage.setItem(storageKey, JSON.stringify(position)); } catch { /* Keep the current position in memory. */ }
  }
  function schedule(delay = 140) {
    clearTimeout(timer);
    if (active && !restoring) timer = setTimeout(capture, delay);
  }
  window.addEventListener('scroll', () => schedule(), { passive: true });
  window.addEventListener('pagehide', capture);
  document.addEventListener('visibilitychange', () => { if (document.hidden) capture(); });
  main.addEventListener('toggle', () => schedule(), true);
  main.addEventListener('click', () => schedule(420));

  return {
    leave() {
      capture();
      active = false; restoring = false; generation++;
      clearTimeout(timer);
      main.classList.remove('home-position-restoring');
    },
    restore(targetId = null) {
      const ticket = ++generation;
      active = true;
      const target = targetId ? document.getElementById(targetId) : null;
      if (!position && !target) { window.scrollTo({ top: 0, behavior: 'instant' }); return; }
      const stored = position || { y: 0, expanded: null, details: [] };
      restoring = true;
      main.classList.add('home-position-restoring');
      if (stored.expanded) main.querySelectorAll('.phase-card').forEach((card, i) => {
        const expanded = stored.expanded[i];
        card.classList.toggle('expanded', expanded);
        card.querySelector('.step-toggle').setAttribute('aria-expanded', String(expanded));
        const details = card.querySelector('.step-details');
        details.inert = !expanded;
        details.setAttribute('aria-hidden', String(!expanded));
      });
      stored.details.forEach(({ id, open }) => {
        const details = document.getElementById(id);
        if (details?.tagName === 'DETAILS' && main.contains(details)) details.open = open;
      });
      if (target) {
        const card = target.closest('.phase-card');
        if (card) {
          card.classList.add('expanded');
          card.querySelector('.step-toggle').setAttribute('aria-expanded', 'true');
          const details = card.querySelector('.step-details');
          details.inert = false;
          details.setAttribute('aria-hidden', 'false');
        }
        if (target.tagName === 'DETAILS') target.open = true;
      }
      const scroll = () => {
        if (target) {
          const offset = (document.querySelector('.header')?.getBoundingClientRect().bottom || 0) + 12;
          window.scrollTo({ top: Math.max(0, target.getBoundingClientRect().top + window.scrollY - offset), behavior: 'instant' });
          return;
        }
        const anchor = stored.anchor;
        const element = anchor && main.querySelectorAll(anchorSelectors[anchor.kind])[anchor.index];
        const top = element?.getBoundingClientRect().height ? element.getBoundingClientRect().top + window.scrollY - anchor.top : stored.y;
        window.scrollTo({ top: Math.max(0, top), behavior: 'instant' });
      };
      scroll();
      requestAnimationFrame(() => {
        if (ticket !== generation) return;
        scroll();
        requestAnimationFrame(() => {
          if (ticket !== generation) return;
          main.classList.remove('home-position-restoring');
          restoring = false;
        });
      });
    },
  };
}

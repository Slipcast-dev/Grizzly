/* Views: sidebar, toolbar, tabs, panes, find bar, dialogs. Port of Features/*.swift and Render/*.swift. */

// ---- Helpers ---------------------------------------------------------------

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k in el) el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5"/><path d="M5 19h14"/>',
  folderPlus: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 10.5v5M9.5 13h5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  split: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>',
  rightPane: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4h7a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-7z" fill="currentColor"/>',
  sidebar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  xCircle: '<circle cx="12" cy="12" r="9" fill="currentColor" stroke="none"/><path d="M9 9l6 6M15 9l-6 6" stroke="var(--bg)"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  docRich: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  docPlain: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 12h6M9 15h6M9 18h4"/>',
  docSearch: '<path d="M13 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4"/><path d="M13 3l5 5v2"/><circle cx="16" cy="16" r="3.5"/><path d="m21 21-2.5-2.5"/>',
  docPlus: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M12 11v6M9 14h6"/>',
  palette: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.2"/><circle cx="12" cy="7.5" r="1.2"/><circle cx="16" cy="10" r="1.2"/><path d="M12 21c-1.5 0-2-1-1.5-2s1-1.5 0-2.5-1.5-1.5-.5-2.5 2.5-.5 4-.5c1.5 0 3 0 3 1.5"/>',
  type: '<path d="M5 7V5h14v2M12 5v14M9 19h6"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  code: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>',
  braces: '<path d="M8 4c-2 0-3 1-3 3v2c0 1-1 3-2 3 1 0 2 2 2 3v2c0 2 1 3 3 3M16 4c2 0 3 1 3 3v2c0 1 1 3 2 3-1 0-2 2-2 3v2c0 2-1 3-3 3"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16M15 4v16"/>',
  list: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h.01M7 12h.01M7 15h.01M11 9h6M11 12h6M11 15h6"/>',
  warning: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><path d="M7.5 8.5h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 0 1 5 .5c0 1.8-2.5 2-2.5 3.5"/><path d="M12 17h.01"/>',
};

function icon(name, size = 16, fill = false) {
  const span = document.createElement('span');
  span.className = 'ico';
  span.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="${fill ? 'currentColor' : 'none'}" `
    + `stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return span;
}

const typeIcon = (type, size = 15) => icon(TYPE_ICONS[type] || 'docPlain', size);
const $ = (id) => document.getElementById(id);

function relativeTime(iso) {
  const diff = (Date.parse(iso) - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(LANG === 'ru' ? 'ru' : 'en', { numeric: 'auto', style: 'short' });
  const units = [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]];
  for (const [unit, secs] of units) if (Math.abs(diff) >= secs) return rtf.format(Math.round(diff / secs), unit);
  return rtf.format(Math.round(diff), 'second');
}

/** Wraps every `#tag` inside `el` in a span (class `hashtag`: colored, clickable); text inside marks and syntax spans is covered. */
function paintTags(el, cls = 'hashtag') {
  if (!el.textContent.includes('#')) return;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const nodes = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.nodeValue.includes('#') && !n.parentElement.closest('.' + cls)) nodes.push(n);
  for (const node of nodes) {
    const found = Library.tagMatches(node.nodeValue);
    for (let k = found.length - 1; k >= 0; k--) {
      const { index, length, tag } = found[k];
      const mid = node.splitText(index);
      mid.splitText(length);
      const span = document.createElement('span');
      span.className = cls;
      span.dataset.tag = tag;
      mid.parentNode.insertBefore(span, mid);
      span.appendChild(mid);
    }
  }
}

const PROSE = ['markdown', 'text', 'rtf', 'tex'];

// ---- Notifications ---------------------------------------------------------------

/** A short message at the bottom of the window; it fades after a couple of seconds (a newer one replaces it). */
let toastTimer = null;
function notify(text, iconName = 'check') {
  const root = $('overlay-root');
  root.querySelectorAll('.toast').forEach((n) => n.remove());
  const el = h('div', { class: 'toast' }, icon(iconName, 16), h('span', null, text));
  root.append(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 250); }, 2400);
}
App.notify = notify;

// ---- Context menus and popovers -------------------------------------------

const Menus = {
  el: null,

  close() {
    if (this.el) { this.el.remove(); this.el = null; }
  },

  build(items) {
    const menu = h('div', { class: 'menu' });
    for (const item of items) {
      if (item.separator) { menu.append(h('div', { class: 'sep' })); continue; }
      const row = h('div', {
        class: 'mi' + (item.disabled ? ' disabled' : '') + (item.danger ? ' danger' : ''),
        onclick: () => {
          if (item.disabled || item.submenu) return;
          Menus.close();
          item.action();
        },
      }, h('span', null, item.label), item.submenu ? icon('right', 12) : null);
      if (item.submenu) row.append(Object.assign(this.build(item.submenu), { className: 'menu sub' }));
      menu.append(row);
    }
    return menu;
  },

  show(x, y, items) {
    this.close();
    const menu = this.build(items);
    menu.classList.add('ctx');
    $('overlay-root').append(menu);
    const r = menu.getBoundingClientRect();
    menu.style.left = Math.max(4, Math.min(x, innerWidth - r.width - 4)) + 'px';
    menu.style.top = Math.max(4, Math.min(y, innerHeight - r.height - 4)) + 'px';
    this.el = menu;
  },

  at(event, items) {
    event.preventDefault();
    this.show(event.clientX, event.clientY, items);
  },

  below(anchor, items) {
    const r = anchor.getBoundingClientRect();
    this.show(r.left, r.bottom + 2, items);
  },
};

const Popover = {
  el: null,
  close() {
    if (this.el) { this.el.remove(); this.el = null; }
  },
  show(anchor, content) {
    this.close();
    const pop = h('div', { class: 'popover' }, content);
    $('overlay-root').append(pop);
    const a = anchor.getBoundingClientRect();
    const r = pop.getBoundingClientRect();
    pop.style.left = Math.max(8, Math.min(a.right - r.width, innerWidth - r.width - 8)) + 'px';
    pop.style.top = a.bottom + 6 + 'px';
    this.el = pop;
  },
};

document.addEventListener('mousedown', (e) => {
  if (Menus.el && !Menus.el.contains(e.target)) Menus.close();
  if (Popover.el && !Popover.el.contains(e.target) && !e.target.closest('[data-popover-anchor]')) Popover.close();
}, true);
window.addEventListener('blur', () => { Menus.close(); });

// ---- Render scheduling -----------------------------------------------------

const pendingParts = new Set();
let flushScheduled = false;

App.render = (parts) => {
  parts.forEach((p) => pendingParts.add(p));
  if (!flushScheduled) { flushScheduled = true; setTimeout(flush, 0); }
};

function flush() {
  flushScheduled = false;
  const has = (p) => pendingParts.has('all') || pendingParts.has(p);
  const sidebar = has('sidebar');
  const toolbar = has('toolbar') || has('main');
  const main = has('main');
  const tabs = !main && has('tabs');
  const dialogs = has('dialogs');
  pendingParts.clear();

  if (sidebar) renderSidebar();
  if (toolbar) renderToolbar();
  if (main) renderMain();
  else if (tabs) { renderTabs(); updatePaneFocus(); }
  if (dialogs) renderErrorDialog();
  if (main || toolbar) {
    const cur = App.current;
    document.title = cur ? `${cur.name} — Grizzly` : 'Grizzly';
  }
}

Library.onChange = () => App.render(['sidebar', 'toolbar']);


/* Dialogs, command palette, library search, export, quick look, settings and commands. */

// ---- Conflict with the disk ---------------------------------------------------

function openMergeDialog(model) {
  const close = () => back.remove();
  const rows = h('div', { class: 'diff' });
  const mark = { insert: '+ ', delete: '− ', equal: '  ' };
  // The diff runs from my text to the disk copy: an "insert" is a line only the disk has.
  const klass = { insert: 'only-disk', delete: 'only-mine', equal: '' };
  const showAll = model.rows.length < 400;
  for (const row of model.rows) {
    if (row.op === 'equal' && !showAll) continue;
    rows.append(h('div', { class: 'diff-row ' + klass[row.op] }, mark[row.op] + row.text));
  }
  const back = h('div', { class: 'modal-back modal-merge' },
    h('div', { class: 'dialog merge' },
      h('div', { class: 'dialog-title' }, t('Файл «%@» изменён на диске', model.name)),
      h('div', { class: 'muted small' }, t('Красным — строки, которые есть только на диске; зелёным — только в вашем тексте.')),
      rows,
      model.merged.conflicts ? h('div', { class: 'warn small' }, t('При объединении будет конфликтов: %d. Они отмечаются как <<<<<<< / ======= / >>>>>>>.', model.merged.conflicts)) : null,
      h('div', { class: 'dialog-actions btn-row' },
        h('button', { class: 'btn', onclick: () => { close(); App.reload(model.id); } }, t('Взять с диска')),
        h('button', { class: 'btn', onclick: () => { close(); App.ignoreChange(model.id); } }, t('Оставить мой текст')),
        h('span', { class: 'grow' }),
        h('button', { class: 'btn', onclick: close }, t('Отмена')),
        h('button', { class: 'btn primary', onclick: () => { close(); App.applyMerge(model); } }, t('Объединить')))));
  $('overlay-root').append(back);
}

// ---- Export ------------------------------------------------------------------

const EXPORT_CSS = `body{font:15px/1.55 "Segoe UI",system-ui,sans-serif;margin:28px 36px;color:#1b1b1f;background:#fff}
h1,h2,h3,h4,h5,h6{line-height:1.25}pre,code{font:13px/1.5 Consolas,monospace}
pre{background:#f1f1f3;padding:12px 14px;border-radius:8px;white-space:pre-wrap;word-break:break-word}code{background:#ececf0;padding:1px 4px;border-radius:4px}pre code{background:none;padding:0}
.md .blk{margin:.4em 0}.md .heading{font-weight:700}.md .li{display:flex;gap:.6em}.md .marker{min-width:1.4em;text-align:right}
.md .quote{display:flex;gap:.8em;opacity:.85}.md .quote .bar{width:3px;background:#999;border-radius:2px}
table{border-collapse:collapse;margin:.8em 0}th,td{border:1px solid #c9c9d0;padding:4px 10px;text-align:left;vertical-align:top}th{background:#ececf0}
hr{border:0;border-top:1px solid #c9c9d0}.hashtag{color:#2563eb}.md img{max-width:100%;height:auto}`;

const escapeHtml = (x) => String(x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Self-contained, light-themed HTML of a document: the page the PDF is printed from. */
async function buildExportHtml(doc, text) {
  const lines = text.split('\n');
  let body;
  if (doc.type === 'markdown') {
    const imageLoads = [];
    const view = markdownView(MarkdownParser.parse(lines), 15, null, doc, null, imageLoads);
    await Promise.all(imageLoads);
    view.querySelectorAll('.image-alt, .code-copy').forEach((el) => el.remove());
    view.querySelectorAll('a[data-url]').forEach((a) => {
      const url = a.dataset.url;
      if (/^(https?:|mailto:)/i.test(url)) a.setAttribute('href', url);
      a.removeAttribute('data-url');
    });
    body = view.outerHTML;
  } else if (doc.type === 'csv') {
    const table = CSV.parse(lines, CSV.detectDelimiter(doc.path, lines));
    body = '<table>' + table.rows.map((r, i) => '<tr>' + r.cells.map((c) => `<${i ? 'td' : 'th'}>${escapeHtml(c)}</${i ? 'td' : 'th'}>`).join('') + '</tr>').join('') + '</table>';
  } else {
    body = '<pre>' + escapeHtml(text) + '</pre>';
  }
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(doc.name)}</title><style>${EXPORT_CSS}</style></head><body>${body}</body></html>`;
}

async function exportCurrent(kind) {
  const doc = App.current;
  if (!doc) return;
  const html = await buildExportHtml(doc, App.textFor(doc));
  const result = await window.api.exportDocument(doc.name, kind, html);
  if (result.ok) notify(t('Экспортировано: %@', baseName(result.path)), 'download');
  else if (result.code !== 'ECANCEL') App.fail(t('Не удалось сохранить «%@».', doc.name));
}

async function copyCurrentAsHtml() {
  const doc = App.current;
  if (!doc) return;
  const text = App.textFor(doc);
  const html = await buildExportHtml(doc, text);
  try {
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard && navigator.clipboard.write) {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([text], { type: 'text/plain' }),
        }),
      ]);
    } else {
      await navigator.clipboard.writeText(html);
    }
    notify(t('Скопировано как HTML.'));
  } catch {
    await navigator.clipboard.writeText(html);
    notify(t('Скопировано как HTML.'));
  }
}

// ---- Command palette ---------------------------------------------------------

/** Ctrl+Shift+P: one list for commands, open tabs, the headings of the open file and the files of the sidebar. */
function openPalette() {
  if (document.querySelector('.modal-palette')) return;
  const doc = App.current;
  const items = [];
  const cmd = (title, run) => items.push({ title, detail: t('Команда'), run });
  cmd(t('Новый файл…'), () => newFile());
  cmd(t('Ежедневная заметка…'), () => createDailyNote());
  cmd(t('Новый файл из шаблона…'), () => openTemplateDialog());
  cmd(t('Открыть…'), () => openFiles());
  cmd(t('Найти во всех файлах…'), () => openLibrarySearch());
  if (doc) {
    cmd(t('Сохранить'), () => App.save(doc.id));
    cmd(t('Сохранить как…'), () => App.saveAs(doc.id));
    cmd(t('Найти…'), () => App.showFind());
    cmd(t('Найти и заменить…'), () => { App.isReplaceVisible = true; App.showFind(); });
    cmd(t('Перейти к строке…'), () => openGoToLine());
    cmd(t('Экспорт в HTML…'), () => exportCurrent('html'));
    cmd(t('Экспорт в PDF…'), () => exportCurrent('pdf'));
    cmd(t('Печать…'), () => window.print());
    cmd(t('Копировать как HTML'), () => copyCurrentAsHtml());
    cmd(t('Закрыть вкладку'), () => App.close(doc.id));
    cmd(t('Режим чтения'), () => App.setMode('reading'));
    cmd(t('Исходник'), () => App.setMode('source'));
    cmd(t('Правка'), () => App.setMode('edit'));
    cmd(t('Режим фокуса'), () => toggleFocusMode());
    cmd(t('Печатная машинка'), () => toggleTypewriter());
    cmd(t('Два файла рядом'), () => App.toggleSplit());
    cmd(t('Синхронная прокрутка'), () => toggleSyncScroll());
    if (App.documents.length >= 2) cmd(t('Сравнить с другим файлом…'), () => openCompareDialog());
    if (App.changedOnDisk.has(doc.id)) cmd(t('Сравнить с файлом на диске…'), () => App.compareWithDisk(doc.id));
    for (const o of Outline.items(App.textFor(doc), doc.type)) {
      items.push({ title: o.title, detail: t('Перейти · строка %d', o.line + 1), run: () => App.goToLine(o.line) });
    }
  }
  cmd(t('Настройки…'), () => openSettings());
  cmd(t('FAQ'), () => openFaq());
  for (const d of App.documents) items.push({ title: d.name, detail: t('Открытая вкладка'), run: () => App.selectTab(d.id) });
  for (const f of Library.data.files) items.push({ title: f.name, detail: f.path, run: () => App.open([f.path]) });

  let selected = 0;
  let shown = [];
  const list = h('div', { class: 'pal-list' });
  const prevFocus = document.activeElement;
  const close = () => { back.remove(); if (prevFocus && prevFocus.isConnected && prevFocus.focus) prevFocus.focus(); };
  const run = (item) => { close(); setTimeout(item.run, 0); };
  const paint = () => {
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    shown = items.filter((it) => { const hay = (it.title + ' ' + it.detail).toLowerCase(); return words.every((w) => hay.includes(w)); }).slice(0, 14);
    selected = Math.min(selected, Math.max(0, shown.length - 1));
    list.replaceChildren(...shown.map((it, i) => h('div', { class: 'pal-item' + (i === selected ? ' on' : ''), onclick: () => run(it) },
      h('span', { class: 'pal-title' }, it.title), h('span', { class: 'pal-detail muted' }, it.detail))));
  };
  const input = h('input', {
    class: 'pal-input', type: 'text', spellcheck: false, placeholder: t('Команда, вкладка, заголовок или файл'),
    oninput: () => { selected = 0; paint(); },
    onkeydown: (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); selected = Math.min(selected + 1, shown.length - 1); paint(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); selected = Math.max(selected - 1, 0); paint(); }
      else if (e.key === 'Enter' && shown[selected]) { e.preventDefault(); run(shown[selected]); }
    },
  });
  const back = h('div', { class: 'modal-back modal-palette', onmousedown: (e) => { if (e.target === e.currentTarget) close(); } },
    h('div', { class: 'palette', role: 'dialog', 'aria-modal': 'true' }, input, list));
  $('overlay-root').append(back);
  paint();
  input.focus();
}

// ---- Full-text library search (Ctrl+Shift+F) --------------------------------

function openLibrarySearch() {
  if (document.querySelector('.modal-lib-search')) return;
  const prevFocus = document.activeElement;
  const close = () => {
    clearTimeout(timer);
    seq++;
    window.api.cancelSearchInFiles?.();
    back.remove();
    if (prevFocus?.isConnected) prevFocus.focus();
  };
  const resultsEl = h('div', { class: 'pal-list lib-search-list' });
  const statusEl = h('div', { class: 'muted small lib-search-status' }, t('Введите текст для поиска по всем файлам библиотеки.'));
  let seq = 0;
  let timer = null;
  let hits = [];
  let selected = 0;

  const openHit = async (hit) => {
    if (!hit) return;
    close();
    await App.open([hit.path]);
    App.goToLine(hit.line);
  };

  const paintHits = () => {
    selected = Math.min(selected, Math.max(0, hits.length - 1));
    resultsEl.replaceChildren(...hits.map((hit, i) => h('div', {
      class: 'pal-item lib-search-hit' + (i === selected ? ' on' : ''),
      onclick: () => openHit(hit),
    },
    h('div', { class: 'lib-search-head' },
      h('span', { class: 'pal-title' }, baseName(hit.path)),
      h('span', { class: 'muted small' }, `:${hit.line + 1}`)),
    h('div', { class: 'lib-search-preview muted small ellipsis' }, hit.preview))));
    const active = resultsEl.querySelector('.pal-item.on');
    if (active) active.scrollIntoView({ block: 'nearest' });
  };

  const runSearch = async () => {
    const q = input.value.trim();
    const mySeq = ++seq;
    if (!q) {
      window.api.cancelSearchInFiles?.();
      hits = [];
      resultsEl.replaceChildren();
      statusEl.textContent = t('Введите текст для поиска по всем файлам библиотеки.');
      return;
    }
    const paths = Library.data.files.map((f) => f.path);
    if (!paths.length) {
      hits = [];
      resultsEl.replaceChildren();
      statusEl.textContent = t('Библиотека пуста.');
      return;
    }
    statusEl.textContent = t('Поиск…');
    try {
      const found = await window.api.searchInFiles(paths, q, { caseSensitive: caseChk.checked });
      if (mySeq !== seq) return;
      hits = found;
    } catch {
      if (mySeq !== seq) return;
      hits = [];
      resultsEl.replaceChildren();
      statusEl.textContent = t('Не удалось выполнить поиск.');
      return;
    }
    selected = 0;
    if (!hits.length) {
      resultsEl.replaceChildren();
      statusEl.textContent = t('Нет совпадений');
      return;
    }
    statusEl.textContent = t('Найдено совпадений: %d', hits.length);
    paintHits();
  };

  const input = h('input', {
    class: 'pal-input', type: 'text', spellcheck: false, placeholder: t('Найти во всех файлах…'),
    oninput: () => {
      seq++;
      window.api.cancelSearchInFiles?.();
      clearTimeout(timer);
      timer = setTimeout(runSearch, 180);
    },
    onkeydown: (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
      else if (e.key === 'ArrowDown' && hits.length) { e.preventDefault(); selected = Math.min(selected + 1, hits.length - 1); paintHits(); }
      else if (e.key === 'ArrowUp' && hits.length) { e.preventDefault(); selected = Math.max(selected - 1, 0); paintHits(); }
      else if (e.key === 'Enter' && hits[selected]) { e.preventDefault(); openHit(hits[selected]); }
    },
  });
  const caseChk = h('input', { type: 'checkbox', onchange: runSearch });
  const bar = h('div', { class: 'lib-search-bar' },
    h('label', { class: 'small muted' }, caseChk, ' ', t('Учитывать регистр')),
    h('span', { class: 'grow' }),
    statusEl);
  const back = h('div', { class: 'modal-back modal-lib-search', onmousedown: (e) => { if (e.target === e.currentTarget) close(); } },
    h('div', { class: 'palette lib-search-modal', role: 'dialog', 'aria-modal': 'true' }, input, bar, resultsEl));
  $('overlay-root').append(back);
  input.focus();
}

// ---- Smart Folder editor ----------------------------------------------------

function openSmartFolderDialog(existing) {
  const prevFocus = document.activeElement;
  const close = () => { back.remove(); if (prevFocus && prevFocus.isConnected && prevFocus.focus) prevFocus.focus(); };
  const nameIn = h('input', { type: 'text', class: 'text-in', value: existing ? existing.name : '', placeholder: t('Название смарт-папки') });
  const tagsIn = h('input', {
    type: 'text', class: 'text-in',
    value: existing && existing.smart ? existing.smart.tags.join(', ') : '',
    placeholder: 'work, todo',
  });
  const matchAll = h('select', { class: 'text-in' },
    h('option', { value: 'all', selected: !existing || !existing.smart || existing.smart.matchAll !== false }, t('Совпадают все теги')),
    h('option', { value: 'any', selected: existing && existing.smart && existing.smart.matchAll === false }, t('Совпадает любой тег')));
  const typesIn = h('input', {
    type: 'text', class: 'text-in',
    value: existing && existing.smart ? (existing.smart.types || []).join(', ') : '',
    placeholder: 'markdown, text, csv',
  });
  const submit = () => {
    const name = nameIn.value.trim();
    const tags = tagsIn.value.split(',').map((s) => Library.cleanTag(s)).filter(Boolean);
    const types = typesIn.value.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (!name || (!tags.length && !types.length)) return;
    const rule = { tags, matchAll: matchAll.value === 'all', types };
    if (existing) Library.updateSmartFolder(existing.id, name, rule);
    else Library.createSmartFolder(name, rule);
    close();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    else if (e.key === 'Enter') { e.preventDefault(); submit(); }
  };
  const back = h('div', { class: 'modal-back modal-smart', onmousedown: (e) => { if (e.target === e.currentTarget) close(); } },
    h('div', { class: 'modal smart-form', role: 'dialog', 'aria-modal': 'true', onkeydown: onKey },
      h('h3', null, existing ? t('Изменить смарт-папку') : t('Новая смарт-папка')),
      h('label', { class: 'small muted' }, t('Название')), nameIn,
      h('label', { class: 'small muted' }, t('Теги (через запятую)')), tagsIn,
      h('label', { class: 'small muted' }, t('Условие')), matchAll,
      h('label', { class: 'small muted' }, t('Типы файлов (необязательно)')), typesIn,
      h('div', { class: 'modal-actions' },
        h('button', { class: 'btn ghost', onclick: close }, t('Отмена')),
        h('button', { class: 'btn primary', onclick: submit }, t('Сохранить')))));
  $('overlay-root').append(back);
  nameIn.focus();
}

// ---- Dialogs ----------------------------------------------------------------

function renderErrorDialog() {
  const root = $('overlay-root');
  root.querySelectorAll('.modal-error').forEach((n) => n.remove());
  if (!App.errorMessage) return;
  const close = () => { App.errorMessage = null; renderErrorDialog(); };
  root.append(h('div', { class: 'modal-back modal-error', onmousedown: (e) => { if (e.target === e.currentTarget) close(); } },
    h('div', { class: 'dialog small' },
      h('div', { class: 'dialog-title' }, t('Ошибка')),
      h('div', { class: 'dialog-body' }, App.errorMessage),
      h('div', { class: 'dialog-actions' }, h('button', { class: 'btn primary', autofocus: true, onclick: close }, 'OK')))));
}

// ---- Quick look: preview a file without opening it -----------------------------

const PREVIEW_LIMIT = 200000;

function closeQuickLook() { document.querySelectorAll('.modal-preview').forEach((n) => n.remove()); }

async function quickLook(id) {
  const file = Library.file(id);
  if (!file) return;
  closeQuickLook();
  const res = await window.api.readFile(file.path);
  if (!res.ok) { Library.setMissing(id, true); App.errorMessage = t('Не удалось открыть «%@».').replace('%@', file.name); renderErrorDialog(); return; }
  const text = res.text.length > PREVIEW_LIMIT ? res.text.slice(0, PREVIEW_LIMIT) + '\n…' : res.text;
  $('overlay-root').append(h('div', { class: 'modal-back modal-preview', onmousedown: (e) => { if (e.target === e.currentTarget) closeQuickLook(); } },
    h('div', { class: 'dialog preview' },
      h('div', { class: 'dialog-head' }, h('div', { class: 'dialog-title ellipsis' }, file.name),
        h('button', { class: 'plain', onclick: closeQuickLook }, icon('x', 16))),
      h('pre', { class: 'preview-body' }, text))));
}

let settingsRefresh = null;

/** Switches the interface language on the fly: the main process rebuilds the menu, the renderer rebuilds its labels. */
async function changeLanguage(choice) {
  setLocale(await window.api.setLanguage(choice));
  languagePref = choice;
  document.title = 'Grizzly';
  $('overlay-root').querySelector('.modal-settings')?.remove();
  settingsRefresh = null;
  buildSidebarFrame();
  buildMainFrame();
  applySidebarVisibility();
  App.render(['all']);
  openSettings();
}

const SETTINGS_PANES = [
  ['appearance', 'Оформление', 'palette'],
  ['text', 'Текст', 'type'],
  ['syntax', 'Подсветка синтаксиса', 'code'],
  ['files', 'Файлы', 'doc'],
  ['language', 'Язык', 'globe'],
  ['updates', 'Обновления', 'refresh'],
];
let settingsPane = 'appearance';

const PROGRAMMING_TYPES = ['python', 'swift', 'cpp', 'csharp', 'javascript', 'typescript', 'css', 'php'];
const MARKUP_TYPES = ['json', 'yaml', 'config', 'xml', 'html', 'tex', 'log'];

function openSettings() {
  const root = $('overlay-root');
  if (root.querySelector('.modal-settings')) return;
  const P = Prefs.values;

  const close = () => {
    root.querySelector('.modal-settings')?.remove();
    settingsRefresh = null;
  };

  const card = (title, ...kids) => h('div', { class: 'card' }, h('div', { class: 'card-title' }, t(title)), ...kids);
  const row = (label, ...kids) => h('div', { class: 'srow' }, h('div', { class: 'slabel' }, t(label)), ...kids);

  const appearance = h('div', { class: 'seg wide' });
  const language = h('div', { class: 'seg wide' });
  const tiles = h('div', { class: 'tiles' });
  const sizeLabel = h('span', { class: 'val' });
  const spacingLabel = h('span', { class: 'val' });
  const previews = [h('div', { class: 'preview' }), h('div', { class: 'preview' })];
  const nav = h('div', { class: 'snav' });
  const body = h('div', { class: 'dialog-scroll' });

  const paintAppearance = () => appearance.replaceChildren(...[['system', 'Как в системе'], ['light', 'Светлая'], ['dark', 'Тёмная']].map(([id, label]) =>
    h('button', { class: Prefs.values.appearance === id ? 'on' : '', onclick: () => Prefs.set({ appearance: id }) }, t(label))));

  const paintLanguage = () => language.replaceChildren(...[['auto', t('Как в системе')], ['ru', 'Русский'], ['en', 'English']].map(([id, label]) =>
    h('button', { class: languagePref === id ? 'on' : '', onclick: () => changeLanguage(id) }, label)));

  const paintTiles = () => tiles.replaceChildren(...THEME_SETS.map((set) => {
    const th = themeVariant(set, Prefs.wantsDark);
    const tile = h('button', { class: 'tile' + (Prefs.values.themeID === set.id ? ' selected' : ''), onclick: () => Prefs.set({ themeID: set.id }) },
      h('div', { class: 'dots' }, [th.heading, th.key, th.string, th.keyword].map((c) => h('i', { style: { background: c } }))),
      h('div', { class: 'tile-name' }, set.name));
    tile.style.background = th.background;
    tile.style.color = th.text;
    return tile;
  }));

  const paintPreview = () => {
    const th = Prefs.theme;
    const size = Prefs.values.fontSize;
    const hsp = Prefs.values.headingSpacing;
    for (const preview of previews) {
      preview.style.background = th.background;
      preview.style.color = th.text;
      preview.style.fontFamily = Prefs.fontFamily;
      preview.replaceChildren(
        h('div', { style: { fontSize: size * 1.5 + 'px', fontWeight: 600, color: th.heading, paddingTop: size * 0.3 * hsp + 'px', paddingBottom: size * 0.2 * hsp + 'px' } }, t('Заголовок')),
        h('div', { style: { fontSize: size + 'px' } }, t('Так будет выглядеть обычный текст документа.')),
        h('div', { class: 'pv-code', style: { fontSize: size * 0.85 + 'px' } },
          Prefs.values.showLineNumbers ? h('span', { style: { color: th.gutter } }, '1') : null,
          h('span', { style: { color: th.key } }, '"key": '), h('span', { style: { color: th.string } }, '"value"')));
    }
    sizeLabel.textContent = `${Math.round(Prefs.values.fontSize)} pt`;
    spacingLabel.textContent = `×${Prefs.values.headingSpacing.toFixed(1)}`;
  };

  const fontSelect = h('select', { onchange: (e) => Prefs.set({ fontName: e.target.value }) },
    FONTS.map((f) => h('option', { value: f, selected: P.fontName === f }, f === SYSTEM_FONT ? t('Системный') : f)));
  const sizeInput = h('input', { type: 'range', min: 10, max: 28, step: 1, value: P.fontSize, oninput: (e) => Prefs.set({ fontSize: Number(e.target.value) }) });
  const spacingInput = h('input', { type: 'range', min: 0.5, max: 2.5, step: 0.1, value: P.headingSpacing, oninput: (e) => Prefs.set({ headingSpacing: Number(e.target.value) }) });
  const check = (label, key) => h('label', { class: 'check' },
    h('input', { type: 'checkbox', checked: P[key], onchange: (e) => Prefs.set({ [key]: e.target.checked }) }), h('span', null, t(label)));

  // Syntax highlighting: a master switch and one switch per language.
  const langChecks = (types) => h('div', { class: 'lang-grid' }, types.map((type) => h('label', { class: 'check' },
    h('input', {
      type: 'checkbox', checked: Syntax.isOn(type), disabled: Prefs.values.syntaxOn === false,
      onchange: (e) => {
        const off = new Set(Prefs.values.syntaxOff || []);
        if (e.target.checked) off.delete(type); else off.add(type);
        Prefs.set({ syntaxOff: [...off] });
      },
    }), h('span', null, TYPE_TITLES[type]))));
  const allBtn = (label, off) => h('button', {
    class: 'btn', disabled: Prefs.values.syntaxOn === false,
    onclick: () => Prefs.set({ syntaxOff: off ? [...PROGRAMMING_TYPES, ...MARKUP_TYPES] : [] }),
  }, t(label));

  const paneContent = {
    appearance: () => [card('Режим', appearance), card('Тема', tiles, h('div', { class: 'small muted' }, t('Dracula и Monokai всегда тёмные.'))), previews[0]],
    text: () => [
      card('Шрифт и размер', row('Шрифт', fontSelect), row('Размер', sizeInput, sizeLabel), row('Отступы заголовков', spacingInput, spacingLabel)),
      card('Исходник', check('Показывать номера строк', 'showLineNumbers')),
      card('Проверка текста',
        check('Проверять орфографию и грамматику в режиме правки', 'spellCheck'),
        h('div', { class: 'small muted' }, t('Русский и английский: ошибки подчёркиваются, исправление — в контекстном меню. Работает в Markdown, TXT, RTF и TeX; в исходном коде проверка выключена.'))),
      previews[1]],
    syntax: () => [
      card('Подсветка синтаксиса',
        check('Включить подсветку синтаксиса', 'syntaxOn'),
        h('div', { class: 'small muted' }, t('Цвета берутся из выбранной темы. Подсветка работает в режимах чтения, исходника и правки, а также в блоках кода Markdown.'))),
      card('Программирование', langChecks(PROGRAMMING_TYPES)),
      card('Разметка и данные', langChecks(MARKUP_TYPES)),
      h('div', { class: 'btn-row' }, allBtn('Включить все', false), allBtn('Выключить все', true))],
    files: () => [card('Обновление', check('Обновлять файл автоматически, когда он изменился на диске', 'autoReload'))],
    language: () => [card('Язык интерфейса', language, h('div', { class: 'small muted' }, t('Язык меняется сразу.')))],
    updates: () => [card('Обновления', ...updatesCard(), h('div', { class: 'small muted' }, t('Лицензия: © 2026 Slipcast-dev. Изменять и распространять Grizzly без письменного согласия автора запрещено.')))],
  };

  const paintNav = () => nav.replaceChildren(...SETTINGS_PANES.map(([id, label, ic]) => h('button', {
    class: 'snav-item' + (settingsPane === id ? ' on' : ''),
    onclick: () => { settingsPane = id; settingsRefresh(); },
  }, icon(ic, 17), h('span', { class: 'ellipsis' }, t(label)))));

  const paintBody = () => {
    const scrollTop = body.scrollTop;
    const current = SETTINGS_PANES.find(([id]) => id === settingsPane) || SETTINGS_PANES[0];
    body.replaceChildren(h('div', { class: 'pane-title' }, t(current[1])), ...paneContent[current[0]]());
    body.scrollTop = scrollTop;
  };

  settingsRefresh = () => {
    paintAppearance();
    paintLanguage();
    paintTiles();
    paintPreview();
    sizeInput.value = Prefs.values.fontSize;
    spacingInput.value = Prefs.values.headingSpacing;
    paintNav();
    paintBody();
  };
  settingsRefresh();

  root.append(h('div', { class: 'modal-back modal-settings', onmousedown: (e) => { if (e.target === e.currentTarget) close(); } },
    h('div', { class: 'dialog settings' },
      h('div', { class: 'dialog-head' }, h('div', { class: 'dialog-title' }, t('Настройки')),
        h('button', { class: 'plain', onclick: close }, icon('x', 16))),
      h('div', { class: 'settings-layout' }, nav, body))));
}

// ---- Updates ------------------------------------------------------------------

/** Состояние обновления, включая ручное сохранение скачанного файла. */
const Update = {
  phase: 'idle', version: null, notes: '', progress: 0, message: '',
  set(patch) { Object.assign(this, patch); updateViews.forEach((fn) => fn()); },
};
const updateViews = new Set();

async function checkForUpdates(silent) {
  if (['checking', 'downloading', 'saving', 'installing'].includes(Update.phase)) return;
  Update.set({ phase: 'checking' });
  const res = await window.api.checkUpdate();
  if (!res.ok) {
    Update.set({ phase: silent ? 'idle' : 'failed', message: t('Не удалось проверить обновления. Проверьте подключение к интернету.') });
  } else if (res.available) {
    Update.set({ phase: 'available', version: res.version, notes: res.notes || '' });
    if (silent) openUpdateDialog();
  } else {
    Update.set({ phase: 'upToDate' });
  }
}

/** What is open right now: tabs, panes, mode and scroll positions, so the restarted app can put it back. */
function sessionSnapshot() {
  document.querySelectorAll('#panes .scroll').forEach((s) => { if (s.dataset.key) scrollMemory.set(s.dataset.key, s.scrollTop); });
  const index = (id) => App.documents.findIndex((d) => d.id === id);
  return {
    paths: App.documents.map((d) => d.path),
    scroll: App.documents.map((d) => scrollMemory.get(`${d.id}:${App.mode}`) || 0),
    left: index(App.selection),
    right: index(App.rightSelection),
    split: App.isSplit,
    focus: App.focusedPane,
    mode: App.mode,
  };
}

/** Reopens what sessionSnapshot saved before the update restart. */
async function restoreSession(s) {
  if (!s || !Array.isArray(s.paths) || !s.paths.length) return;
  const ids = new Map();
  for (let i = 0; i < s.paths.length; i++) {
    const p = s.paths[i];
    if (typeof p !== 'string') continue;
    const known = Library.fileByPath(p);
    await App.show(known ? known.id : null, p, 'left', false);
    const doc = App.documents.find((d) => d.path === p);
    if (doc) ids.set(i, doc.id);
  }
  if (!App.documents.length) return;
  if (['reading', 'source', 'edit'].includes(s.mode)) App.mode = s.mode;
  const left = ids.get(s.left) || App.documents[0].id;
  const right = ids.get(s.right);
  App.selection = left;
  App.isSplit = !!s.split && !!right && right !== left;
  App.rightSelection = App.isSplit ? right : null;
  App.focusedPane = App.isSplit && s.focus === 'right' ? 'right' : 'left';
  App.selectedFileID = App.current?.libraryID || null;
  s.paths.forEach((_, i) => { if (ids.has(i) && s.scroll && s.scroll[i] > 0) scrollMemory.set(`${ids.get(i)}:${App.mode}`, s.scroll[i]); });
  App.render(['all']);
}

async function installUpdate() {
  Update.set({ phase: 'downloading', progress: 0 });
  const downloaded = await window.api.downloadUpdate();
  if (!downloaded.ok) {
    Update.set({ phase: 'failed', message: downloaded.code === 'ECHECKSUM'
      ? t('Контрольная сумма файла не совпала. Обновление не установлено.')
      : downloaded.code === 'ENETWORK'
        ? t('Не удалось скачать обновление. Проверьте подключение к интернету.')
        : t('Не удалось скачать обновление.') });
    return;
  }
  if (downloaded.manual) {
    Update.set({ phase: 'saving' });
    const applied = await window.api.applyUpdate();
    if (applied.code === 'MANUAL') Update.set({ phase: 'saved' });
    else if (applied.code === 'ECANCEL') Update.set({ phase: 'available' });
    else Update.set({ phase: 'failed', message: t('Не удалось сохранить файл обновления.') });
    return;
  }
  // Снимок требуется для восстановления вкладок после перезапуска приложения.
  if (!(await App.confirmDiscard(App.documents.map((d) => d.id)))) { Update.set({ phase: 'available' }); return; }
  Update.set({ phase: 'installing' });
  if (!(await window.api.saveSession(sessionSnapshot()))) {
    Update.set({ phase: 'failed', message: t('Не удалось сохранить открытые вкладки для перезапуска.') });
    return;
  }
  const applied = await window.api.applyUpdate();
  if (applied.code === 'MANUAL') Update.set({ phase: 'saved' });
  else if (applied.code === 'ECANCEL') Update.set({ phase: 'available' });
  else if (!applied.ok) Update.set({ phase: 'failed', message: t('Не удалось установить обновление.') });
}

/** The status block with its buttons: used in Settings and in the dialog shown after the check at launch. */
function updatesCard() {
  const box = h('div', { class: 'update-box' });
  const paint = () => {
    const U = Update;
    const busy = ['checking', 'downloading', 'saving', 'installing'].includes(U.phase);
    const kids = [];
    if (U.phase === 'checking') kids.push(h('div', null, t('Проверяем обновления…')));
    if (U.phase === 'upToDate') kids.push(h('div', { class: 'ok' }, '✓ ' + t('У вас установлена последняя версия.')));
    if (U.phase === 'available') {
      kids.push(h('div', { class: 'update-title' }, t('Вышла новая версия %@', U.version)),
        h('div', { class: 'small muted' }, t('Установлена версия %@.', appVersion)),
        U.notes ? h('pre', { class: 'update-notes' }, U.notes) : null,
        h('div', { class: 'btn-row' },
          h('button', { class: 'btn primary', onclick: installUpdate }, t('Скачать обновление')),
          h('button', { class: 'btn', onclick: closeUpdateDialog }, t('Позже'))));
    }
    if (U.phase === 'downloading') {
      kids.push(h('div', null, t('Загрузка обновления… %lld%%', Math.round(U.progress * 100))),
        h('progress', { max: 1, value: U.progress }));
    }
    if (U.phase === 'saving') kids.push(h('div', null, t('Выберите, куда сохранить файл обновления.')));
    if (U.phase === 'saved') kids.push(h('div', { class: 'ok' }, t('Файл обновления сохранён. Запустите его вручную.')));
    if (U.phase === 'installing') kids.push(h('div', null, t('Устанавливаем… Grizzly перезапустится.')));
    if (U.phase === 'failed') kids.push(h('div', { class: 'warn' }, U.message));
    box.replaceChildren(
      h('div', { class: 'srow' }, h('div', { class: 'slabel' }, t('Установленная версия')), h('span', null, appCodename ? appVersion + ' ' + appCodename : appVersion)),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn', disabled: busy, onclick: () => checkForUpdates(false) }, t('Проверить обновления'))),
      ...kids,
      h('div', { class: 'small muted' }, t('Grizzly проверяет GitHub при каждом запуске. Способ установки зависит от платформы и подписи обновления.')));
  };
  paint();
  const view = () => { if (box.isConnected) paint(); else updateViews.delete(view); };
  updateViews.add(view);
  return [box];
}

function closeUpdateDialog() { document.querySelectorAll('.modal-update').forEach((n) => n.remove()); }

/** Shown over the window when the check at launch finds a newer version. */
function openUpdateDialog() {
  if (document.querySelector('.modal-update')) return;
  const box = h('div', { class: 'update-box' });
  const paint = () => {
    const U = Update;
    box.replaceChildren();
    if (U.phase === 'available') {
      box.append(h('div', { class: 'update-title' }, t('Вышла новая версия %@', U.version)),
        h('div', { class: 'small muted' }, t('Установлена версия %@.', appVersion)),
        U.notes ? h('pre', { class: 'update-notes' }, U.notes) : null,
        h('div', { class: 'dialog-actions' },
          h('button', { class: 'btn', onclick: closeUpdateDialog }, t('Позже')),
          h('button', { class: 'btn primary', onclick: installUpdate }, t('Скачать обновление'))));
    } else if (U.phase === 'downloading') {
      box.append(h('div', null, t('Загрузка обновления… %lld%%', Math.round(U.progress * 100))), h('progress', { max: 1, value: U.progress }));
    } else if (U.phase === 'saving') {
      box.append(h('div', null, t('Выберите, куда сохранить файл обновления.')));
    } else if (U.phase === 'saved') {
      box.append(h('div', { class: 'ok' }, t('Файл обновления сохранён. Запустите его вручную.')),
        h('div', { class: 'dialog-actions' }, h('button', { class: 'btn', onclick: closeUpdateDialog }, t('Закрыть'))));
    } else if (U.phase === 'installing') {
      box.append(h('div', null, t('Устанавливаем… Grizzly перезапустится.')));
    } else if (U.phase === 'failed') {
      box.append(h('div', { class: 'warn' }, U.message),
        h('div', { class: 'dialog-actions' }, h('button', { class: 'btn', onclick: closeUpdateDialog }, t('Закрыть'))));
    } else {
      closeUpdateDialog();
    }
  };
  paint();
  const view = () => { if (box.isConnected) paint(); else updateViews.delete(view); };
  updateViews.add(view);
  $('overlay-root').append(h('div', { class: 'modal-back modal-update' }, h('div', { class: 'dialog update' }, box)));
}

let appVersion = '';
let appCodename = '';
function initUpdates(version, codename) {
  appVersion = version;
  appCodename = codename || '';
  window.api.onUpdateProgress((p) => Update.set({ progress: p }));
}

// ---- Commands shared by menu, toolbar and boot ------------------------------

async function openFolders() {
  const dirs = await window.api.openFolderDialog();
  for (const d of dirs || []) await App.importFolder(d);
}

/** Creates a file (name, place and format are chosen in the save dialog) and opens it for editing. */
async function newFile() {
  const result = await window.api.newFile();
  if (!result.ok) {
    if (result.code !== 'ECANCEL') App.fail(t('Не удалось создать «%@».', result.name || ''));
    return;
  }
  await App.open([result.path]);
  App.setMode('edit');
}

async function openFiles() {
  const paths = await window.api.openDialog();
  if (paths && paths.length) App.open(paths);
}

/** The window is closing with unsaved edits: ask about every file (save / don't save / cancel), then really close. */
async function closeWindow() {
  if (await App.confirmDiscard(App.documents.map((d) => d.id))) await window.api.closeWindow();
}

async function openGoToLine() {
  const doc = App.current;
  if (!doc) return;
  const raw = await askText(t('Перейти к строке…'), '', t('Перейти'));
  if (!raw) return;
  const n = parseInt(raw.trim(), 10);
  if (!Number.isFinite(n) || n < 1) return;
  App.goToLine(Math.min(n - 1, Math.max(0, doc.lines.length - 1)));
}

function todayISO() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const NOTE_TEMPLATES = [
  {
    id: 'daily',
    name: () => t('Ежедневная заметка'),
    file: () => `${todayISO()}.md`,
    body: () => `---\ndate: ${todayISO()}\ntags: [daily]\n---\n\n# ${todayISO()}\n\n## ${t('Задачи')}\n- [ ] \n\n## ${t('Заметки')}\n\n`,
  },
  {
    id: 'meeting',
    name: () => t('Заметка со встречи'),
    file: () => `meeting-${todayISO()}.md`,
    body: () => `---\ndate: ${todayISO()}\ntags: [meeting]\n---\n\n# ${t('Встреча')} (${todayISO()})\n\n## ${t('Участники')}\n- \n\n## ${t('Повестка')}\n- \n\n## ${t('Итоги и задачи')}\n- [ ] \n`,
  },
  {
    id: 'checklist',
    name: () => t('Чек-лист'),
    file: () => `checklist-${todayISO()}.md`,
    body: () => `# ${t('Чек-лист')}\n\n- [ ] \n- [ ] \n- [ ] \n`,
  },
];

async function createFromTemplate(tpl) {
  const res = await window.api.saveAs(tpl.file(), tpl.body(), 'UTF-8');
  if (!res.ok) {
    if (res.code !== 'ECANCEL') App.fail(t('Не удалось создать «%@».', tpl.file()));
    return;
  }
  await App.open([res.path]);
  App.setMode('edit');
}

function createDailyNote() { return createFromTemplate(NOTE_TEMPLATES[0]); }

function openTemplateDialog() {
  if (document.querySelector('.modal-smart')) return;
  const prevFocus = document.activeElement;
  const close = () => { back.remove(); if (prevFocus && prevFocus.isConnected && prevFocus.focus) prevFocus.focus(); };
  const list = h('div', { class: 'pal-list' }, ...NOTE_TEMPLATES.map((tpl) => h('div', {
    class: 'pal-item',
    onclick: () => { close(); createFromTemplate(tpl); },
  }, h('span', { class: 'pal-title' }, tpl.name()), h('span', { class: 'pal-detail muted' }, tpl.file()))));
  const back = h('div', { class: 'modal-back modal-smart', onmousedown: (e) => { if (e.target === e.currentTarget) close(); } },
    h('div', { class: 'palette', role: 'dialog', 'aria-modal': 'true' },
      h('div', { class: 'lib-search-bar' }, h('strong', null, t('Новый файл из шаблона…'))),
      list));
  $('overlay-root').append(back);
}

function toggleFocusMode() {
  App.ui.focusMode = !App.ui.focusMode;
  document.body.classList.toggle('focus-mode', !!App.ui.focusMode);
  notify(App.ui.focusMode ? t('Режим фокуса включён.') : t('Режим фокуса выключен.'));
}

function toggleTypewriter() {
  App.ui.typewriter = !App.ui.typewriter;
  notify(App.ui.typewriter ? t('Печатная машинка включена.') : t('Печатная машинка выключена.'));
}

function toggleSyncScroll() {
  App.ui.syncScroll = !App.ui.syncScroll;
  App.render(['main']);
  notify(App.ui.syncScroll ? t('Синхронная прокрутка включена.') : t('Синхронная прокрутка выключена.'));
}

function openCompareDialog() {
  const cur = App.current;
  const others = App.documents.filter((d) => !cur || d.id !== cur.id);
  if (!cur || !others.length) return;
  const prevFocus = document.activeElement;
  const close = () => { back.remove(); if (prevFocus && prevFocus.isConnected && prevFocus.focus) prevFocus.focus(); };
  const diffBox = h('div', { class: 'diff' });
  const summary = h('span', { class: 'muted small' }, '');
  const sel = h('select', { class: 'text-in' }, ...others.map((d) => h('option', { value: d.id }, d.name)));

  const renderDiff = () => {
    const other = others.find((d) => d.id === sel.value) || others[0];
    const rows = LineDiff.diff(App.textFor(cur).split('\n'), App.textFor(other).split('\n'));
    const added = rows.filter((r) => r.op === 'insert').length;
    const removed = rows.filter((r) => r.op === 'delete').length;
    summary.textContent = `+${added} / −${removed}`;
    const mark = { insert: '+ ', delete: '− ', equal: '  ' };
    const frag = document.createDocumentFragment();
    for (const r of rows) {
      const cls = r.op === 'insert' ? ' only-mine' : r.op === 'delete' ? ' only-disk' : '';
      frag.append(h('div', { class: 'diff-row' + cls }, mark[r.op] + r.text));
    }
    diffBox.replaceChildren(frag);
  };
  sel.onchange = renderDiff;
  renderDiff();

  const back = h('div', { class: 'modal-back modal-smart', onmousedown: (e) => { if (e.target === e.currentTarget) close(); } },
    h('div', { class: 'dialog merge', role: 'dialog', 'aria-modal': 'true' },
      h('div', { class: 'head' },
        h('strong', null, `${cur.name} ↔ `),
        sel,
        summary,
        h('span', { class: 'grow' }),
        h('button', { class: 'btn', onclick: close }, t('Закрыть'))),
      diffBox));
  $('overlay-root').append(back);
}

function runCommand(action) {
  switch (action) {
    case 'open': openFiles(); break;
    case 'openFolder': openFolders(); break;
    case 'newFile': newFile(); break;
    case 'dailyNote': createDailyNote(); break;
    case 'fromTemplate': openTemplateDialog(); break;
    case 'closeTab': if (App.current && !App.isPinned(App.current.id)) App.close(App.current.id); break;
    case 'closeWindow': closeWindow(); break;
    case 'settings': openSettings(); break;
    case 'find': App.showFind(); break;
    case 'replace': if (App.documents.length) { App.isReplaceVisible = true; App.showFind(); } break;
    case 'searchLibrary': openLibrarySearch(); break;
    case 'goToLine': openGoToLine(); break;
    case 'compareFiles': openCompareDialog(); break;
    case 'exportHtml': exportCurrent('html'); break;
    case 'exportPdf': exportCurrent('pdf'); break;
    case 'print': if (App.current) window.print(); break;
    case 'copyHtml': copyCurrentAsHtml(); break;
    case 'palette': openPalette(); break;
    case 'findNext': App.stepMatch(1); break;
    case 'findPrev': App.stepMatch(-1); break;
    case 'nextTab': App.cycleTab(1); break;
    case 'prevTab': App.cycleTab(-1); break;
    case 'split': if (App.documents.length) App.toggleSplit(); break;
    case 'toggleSyncScroll': toggleSyncScroll(); break;
    case 'toggleFocus': toggleFocusMode(); break;
    case 'toggleTypewriter': toggleTypewriter(); break;
    case 'modeReading': App.setMode('reading'); break;
    case 'modeSource': App.setMode('source'); break;
    case 'modeEdit': App.setMode('edit'); break;
    case 'saveAs': if (App.current) App.saveAs(App.current.id); break;
    case 'save': if (App.current) App.save(App.current.id); break;
    case 'reload': if (App.current) App.refresh(App.current.id); break;
    case 'fontUp': Prefs.resizeFont(1); break;
    case 'fontDown': Prefs.resizeFont(-1); break;
  }
}

function initDragAndDrop() {
  const hintEl = $('drop-hint');
  let depth = 0;
  const external = (e) => e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files');
  window.addEventListener('dragenter', (e) => { if (external(e)) { depth++; hintEl.hidden = false; hintEl.textContent = t('Открыть'); } });
  window.addEventListener('dragleave', (e) => { if (external(e) && --depth <= 0) { depth = 0; hintEl.hidden = true; } });
  window.addEventListener('dragover', (e) => { if (external(e)) e.preventDefault(); });
  window.addEventListener('drop', (e) => {
    depth = 0;
    hintEl.hidden = true;
    if (!external(e)) return;
    e.preventDefault();
    const paths = Array.from(e.dataTransfer.files).map((f) => window.api.pathForFile(f)).filter(Boolean);
    if (paths.length) App.openPaths(paths);
  });
}

document.addEventListener('keydown', (e) => {
  // Select All outside of text fields selects the whole document text, not just the visible part of the page.
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'a'
      && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName)) {
    const area = (document.querySelector('.pane-header.focused') || {}).parentElement?.querySelector('.scroll') || document.querySelector('.scroll');
    if (area) {
      e.preventDefault();
      const range = document.createRange();
      range.selectNodeContents(area);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
    return;
  }
  if (e.key === ' ' && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|BUTTON)$/.test(document.activeElement && document.activeElement.tagName)) {
    if (document.querySelector('.modal-preview')) { e.preventDefault(); closeQuickLook(); return; }
    if (App.selectedFileID && !document.querySelector('.modal-back')) { e.preventDefault(); quickLook(App.selectedFileID); return; }
  }
  if (e.key !== 'Escape') return;
  if (document.querySelector('.modal-preview')) { closeQuickLook(); return; }
  if (Menus.el || Popover.el) { Menus.close(); Popover.close(); return; }
  const overlay = document.querySelector('.modal-lib-search, .modal-smart, .modal-palette, .modal-faq');
  if (overlay) { overlay.remove(); return; }
  const settings = document.querySelector('.modal-settings');
  if (settings) { settings.remove(); settingsRefresh = null; return; }
  if (App.errorMessage) { App.errorMessage = null; renderErrorDialog(); return; }
  if (App.isFindVisible) App.hideFind();
});

function buildUI() {
  buildSidebarFrame();
  buildMainFrame();
  initResizer();
  initDragAndDrop();
  applySidebarVisibility();
  Prefs.onChange(() => {
    applyTheme();
    if (settingsRefresh) settingsRefresh();
    App.render(['all']);
  });
}


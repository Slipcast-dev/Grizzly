/* Main workspace: toolbar, tabs, find bar, panes and document renderers. */

// ---- Toolbar ---------------------------------------------------------------

function renderToolbar() {
  const bar = $('toolbar');
  const noDocs = App.documents.length === 0;
  const btn = (name, title, onclick, extra = {}) => h('button', { class: 'tb', title, onclick, ...extra }, icon(name, 17));

  const bookmarkLines = Library.bookmarks((App.current || {}).libraryID);
  const bmBtn = h('button', {
    class: 'tb', title: t('Закладки'), disabled: !App.current, 'data-popover-anchor': '1',
    onclick: (e) => toggleBookmarksPopover(e.currentTarget),
  }, icon('bookmark', 17, bookmarkLines.length > 0));

  // Three zones: sidebar toggle and file name on the left, the mode switch exactly in the middle, tools on the right.
  bar.replaceChildren(
    h('div', { class: 'tb-left' },
      btn('sidebar', t('Боковая панель'), () => { App.ui.sidebarVisible = !App.ui.sidebarVisible; applySidebarVisibility(); }),
      h('div', { class: 'title' }, (App.current || {}).name || 'Grizzly')),
    h('div', { class: 'seg', title: t('Режим просмотра') },
      ...[['reading', 'Чтение'], ['source', 'Исходник'], ['edit', 'Правка']].map(([mode, label]) => h('button', {
        class: App.mode === mode ? 'on' : '', onclick: () => App.setMode(mode),
      }, t(label)))),
    h('div', { class: 'tb-right' },
      btn(App.isSplit ? 'rightPane' : 'split', t('Два файла рядом (⌘\\)'), () => App.toggleSplit(), { disabled: noDocs, class: 'tb' + (App.isSplit ? ' active' : '') }),
      btn('search', t('Найти (⌘F)'), () => App.showFind(), { disabled: noDocs }),
      btn('docSearch', t('Найти во всех файлах…'), () => openLibrarySearch(), { disabled: Library.data.files.length === 0 }),
      h('button', {
        class: 'tb', title: t('Оглавление'), disabled: !App.current || !Outline.items(App.textFor(App.current), App.current.type).length,
        'data-popover-anchor': '1', onclick: (e) => toggleOutlinePopover(e.currentTarget),
      }, icon('list', 17)),
      bmBtn,
      h('button', { class: 'tb text', title: t('Уменьшить текст'), onclick: () => Prefs.resizeFont(-1) }, 'A−'),
      h('button', { class: 'tb text big', title: t('Увеличить текст'), onclick: () => Prefs.resizeFont(1) }, 'A+'),
      // Rightmost: the system emoji picker, for the text being edited.
      h('button', {
        class: 'tb text emoji-btn', title: t('Эмодзи и символы (Win+.)'), disabled: App.mode !== 'edit' || noDocs,
        onclick: () => { const ta = document.querySelector('textarea.editor-text'); if (ta) { ta.focus(); window.api.showEmojiPanel(); } },
      }, '😀')),
  );
}

/** Headings of the open document (declarations for code); a click scrolls to the line. */
function toggleOutlinePopover(anchor) {
  if (Popover.el) { Popover.close(); return; }
  const doc = App.current;
  if (!doc) return;
  const list = h('div', { class: 'bm-list' });
  for (const item of Outline.items(App.textFor(doc), doc.type)) {
    const row = h('button', { class: 'bm-go', onclick: () => { Popover.close(); App.goToLine(item.line); } },
      h('span', { class: 'bm-text' }, item.title));
    row.style.paddingLeft = (item.level - 1) * 12 + 'px';
    list.append(h('div', { class: 'bm-row' }, row));
  }
  Popover.show(anchor, h('div', { class: 'bookmarks' }, h('div', { class: 'pop-title' }, t('Оглавление')), list));
}

function toggleBookmarksPopover(anchor) {
  if (Popover.el) { Popover.close(); return; }
  const doc = App.current;
  if (!doc) return;

  const content = h('div', { class: 'bookmarks' });
  const fill = () => {
    const lines = Library.bookmarks(doc.libraryID);
    content.replaceChildren(h('div', { class: 'pop-title' }, t('Закладки')));
    if (!lines.length) {
      content.append(h('div', { class: 'muted' }, t('Пока нет закладок. В режиме «Исходник» нажмите на номер строки, чтобы поставить закладку.')));
      return;
    }
    const list = h('div', { class: 'bm-list' });
    for (const line of lines) {
      const preview = doc.lines[line - 1] ?? '';
      list.append(h('div', { class: 'bm-row' },
        h('button', {
          class: 'bm-go',
          onclick: () => { Popover.close(); App.goToLine(line - 1); },
        }, h('span', { class: 'bm-num' }, line),
        h('span', { class: 'bm-text' }, preview.trim() ? preview : t('(пустая строка)'))),
        h('button', {
          class: 'bm-del', title: t('Убрать закладку'),
          onclick: () => { Library.toggleBookmark(doc.libraryID, line); syncBookmarks(); fill(); },
        }, icon('xCircle', 15))));
    }
    content.append(list);
  };
  fill();
  Popover.show(anchor, content);
}

/** Repaints bookmark markers in the source view without rebuilding it. */
function syncBookmarks() {
  document.querySelectorAll('.pane').forEach((paneEl) => {
    const doc = App.doc(paneEl.dataset.pane);
    if (!doc) return;
    const set = new Set(Library.bookmarks(doc.libraryID));
    paneEl.querySelectorAll('.gutter').forEach((g) => {
      const on = set.has(Number(g.dataset.line));
      g.classList.toggle('bookmarked', on);
      g.title = on ? t('Убрать закладку') : t('Поставить закладку');
    });
  });
  renderToolbar();
}


// ---- Main area: tabs, find bar, panes -------------------------------------

const scrollMemory = new Map();
let lastScrollToken = null;
let lastFindFocusToken = 0;
let findBarEl = null;
let findDebounce = null;

function buildMainFrame() {
  const input = h('input', {
    id: 'find-input', type: 'text', placeholder: t('Найти в документе'), spellcheck: false,
    oninput: (e) => {
      clearTimeout(findDebounce);
      const value = e.target.value;
      findDebounce = setTimeout(() => App.setQuery(value), 60);
    },
    onkeydown: (e) => {
      if (e.key === 'Enter') { clearTimeout(findDebounce); App.findQuery === e.target.value || (App.findQuery = e.target.value, App.recomputeMatches(true)); App.stepMatch(e.shiftKey ? -1 : 1); }
      else if (e.key === 'Escape') App.hideFind();
    },
  });
  const replaceInput = h('input', {
    id: 'replace-input', type: 'text', placeholder: t('Заменить на'), spellcheck: false,
    oninput: (e) => { App.replaceText = e.target.value; },
    onkeydown: (e) => {
      if (e.key === 'Enter') { e.preventDefault(); App.replaceText = e.target.value; App.replaceCurrent(); }
      else if (e.key === 'Escape') App.hideFind();
    },
  });
  const optionButton = (name, label, title) => h('button', {
    class: 'plain opt', id: 'opt-' + name, title: t(title), onclick: () => App.setFindOption(name, !App.findOptions[name]),
  }, label);
  findBarEl = h('div', { id: 'findbar', hidden: true },
    h('div', { class: 'fb-row' },
      h('button', { class: 'plain', id: 'replace-toggle', title: t('Заменить'), onclick: () => { App.isReplaceVisible = !App.isReplaceVisible; App.render(['main']); } }, icon('down', 14)),
      icon('search', 15), input,
      optionButton('caseSensitive', 'Aa', 'Учитывать регистр'),
      optionButton('wholeWord', 'W', 'Слово целиком'),
      optionButton('regex', '.*', 'Регулярное выражение'),
      h('span', { id: 'find-count' }),
      h('button', { class: 'plain', title: t('Предыдущее совпадение (⌘⇧G)'), onclick: () => App.stepMatch(-1) }, icon('up', 16)),
      h('button', { class: 'plain', title: t('Следующее совпадение (⌘G)'), onclick: () => App.stepMatch(1) }, icon('down', 16)),
      h('button', { class: 'plain link', onclick: () => App.hideFind() }, t('Готово'))),
    h('div', { class: 'fb-row', id: 'replace-row', hidden: true },
      icon('refresh', 15), replaceInput,
      h('button', { class: 'btn sm', id: 'replace-one', onclick: () => App.replaceCurrent() }, t('Заменить')),
      h('button', { class: 'btn sm', id: 'replace-all', onclick: () => App.replaceAll() }, t('Заменить все'))));

  $('main').replaceChildren(
    h('div', { id: 'empty', hidden: true }),
    h('div', { id: 'tabs' }),
    findBarEl,
    h('div', { id: 'panes' }));

  // Links inside rendered Markdown open in the default browser.
  if ($('main').dataset.linksBound) return;
  $('main').dataset.linksBound = '1';
  $('main').addEventListener('click', (e) => {
    const tag = e.target.closest('.hashtag');
    if (tag && !window.getSelection().toString()) { showTag(tag.dataset.tag); return; }
    const a = e.target.closest('a[data-url]');
    if (!a) return;
    e.preventDefault();
    window.api.openExternal(a.dataset.url);
  });
}

function renderMain() {
  const empty = App.documents.length === 0;
  $('empty').hidden = !empty;
  $('tabs').hidden = empty;
  $('panes').hidden = empty;
  if (empty) {
    renderEmpty();
    $('panes').replaceChildren();
    findBarEl.hidden = true;
    return;
  }
  renderTabs();
  renderFind();
  renderPanes();
}

function renderEmpty() {
  const recents = Library.recents.slice(0, 5);
  const recentBlock = recents.length
    ? h('div', { class: 'empty-recents' },
      h('div', { class: 'empty-recents-title' }, t('Недавние файлы')),
      ...recents.map((entry) => h('button', {
        class: 'empty-recent-btn',
        title: entry.path,
        onclick: () => App.open([entry.path]),
      }, typeIcon(fileTypeOf(entry.path), 14), h('span', { class: 'ellipsis grow' }, entry.name))))
    : null;
  $('empty').replaceChildren(
    h('div', { class: 'empty-card' },
      icon('docSearch', 46),
      h('div', { class: 'empty-title' }, t('Откройте файл')),
      h('div', { class: 'muted center pre' }, t('Перетащите Markdown или текстовый файл в окно\nили нажмите ⌘O.')),
      h('button', { class: 'btn primary', onclick: () => openFiles() }, t('Открыть…')),
      recentBlock));
}

function renderFind() {
  findBarEl.hidden = !App.isFindVisible;
  if (!App.isFindVisible) return;
  const input = $('find-input');
  if (document.activeElement !== input && input.value !== App.findQuery) input.value = App.findQuery;
  const count = $('find-count');
  const invalid = !TextSearch.isValid(App.findQuery, App.findOptions);
  count.classList.toggle('bad', invalid);
  input.classList.toggle('bad', invalid);
  for (const name of ['caseSensitive', 'wholeWord', 'regex']) $('opt-' + name).classList.toggle('on', !!App.findOptions[name]);
  $('replace-row').hidden = !App.isReplaceVisible;
  if (document.activeElement !== $('replace-input') && $('replace-input').value !== App.replaceText) $('replace-input').value = App.replaceText;
  $('replace-one').disabled = !App.currentMatch;
  $('replace-all').disabled = !App.matches.length;
  if (!App.findQuery) count.textContent = '';
  else if (invalid) count.textContent = t('Неверное выражение');
  else if (!App.matches.length) count.textContent = t('Нет совпадений');
  else count.textContent = t('%d из %d', App.matchIndex + 1, App.matches.length);
  if (App.findFocusToken !== lastFindFocusToken) {
    lastFindFocusToken = App.findFocusToken;
    input.focus();
    input.select();
  }
}

function renderTabs() {
  const bar = $('tabs');
  if (!bar.dataset.wheelBound) {
    bar.dataset.wheelBound = '1';
    bar.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && bar.scrollWidth > bar.clientWidth) {
        e.preventDefault();
        bar.scrollLeft += e.deltaY;
      }
    }, { passive: false });
  }
  const scroll = bar.scrollLeft;
  bar.replaceChildren(...App.documents.map(tabItem));
  bar.scrollLeft = scroll;
}

function tabItem(doc) {
  const isLeft = App.selection === doc.id;
  const isRight = App.isSplit && App.rightSelection === doc.id;
  const isFocused = !!App.current && App.current.id === doc.id;
  const pinned = App.isPinned(doc.id);
  return h('div', {
    class: 'tab' + (isFocused ? ' focused' : isLeft || isRight ? ' shown' : '') + (pinned ? ' pinned' : ''),
    title: doc.path,
    onclick: (e) => App.selectTab(doc.id, e.altKey),
    onauxclick: (e) => { if (e.button === 1 && !pinned) App.close(doc.id); },
    oncontextmenu: (e) => Menus.at(e, [
      { label: pinned ? t('Открепить вкладку') : t('Закрепить вкладку'), action: () => App.togglePin(doc.id) },
      { label: t('Открыть справа'), action: () => App.selectTab(doc.id, true) },
      { separator: true },
      { label: t('Закрыть'), disabled: pinned, action: () => App.close(doc.id) },
      { label: t('Закрыть остальные'), disabled: App.documents.length < 2, action: () => App.closeOthers(doc.id) },
    ]),
  },
  pinned ? h('span', { class: 'tab-pin', title: t('Закреплённая вкладка') }, '📌') : typeIcon(doc.type, 14),
  h('span', { class: 'tab-name ellipsis' }, doc.name),
  App.isDirty(doc) ? h('span', { class: 'tab-dirty', title: t('Есть несохранённые изменения.') }, '●') : null,
  isRight ? h('span', { class: 'tab-right', title: t('Показан в правой панели') }, icon('rightPane', 12)) : null,
  pinned ? null : h('button', {
    class: 'tab-close plain', title: t('Закрыть вкладку'),
    onclick: (e) => { e.stopPropagation(); App.close(doc.id); },
  }, icon('x', 11)));
}

let syncingScroll = false;

function renderPanes() {
  const panes = $('panes');
  rememberEditors();
  // Remember where each pane was scrolled before it is rebuilt.
  const openKeys = new Set(App.documents.map((doc) => doc.id));
  panes.querySelectorAll('.scroll').forEach((s) => {
    if (s.dataset.key && openKeys.has(s.dataset.key.split(':', 1)[0])) scrollMemory.set(s.dataset.key, s.scrollTop);
  });

  const target = App.scrollTarget;
  const fresh = target && target.token !== lastScrollToken;
  const els = [buildPane('left', fresh ? target : null)];
  if (App.isSplit) els.push(h('div', { class: 'pane-divider' }), buildPane('right', fresh ? target : null));
  panes.replaceChildren(...els);

  const scrollers = [...panes.querySelectorAll('.pane .scroll, .pane textarea.editor-text')];
  for (const paneEl of panes.querySelectorAll('.pane')) {
    const scroller = paneEl.querySelector('.scroll');
    if (!scroller) continue;
    const saved = scrollMemory.get(scroller.dataset.key);
    if (saved != null) scroller.scrollTop = saved;
  }
  if (App.isSplit && App.ui.syncScroll && scrollers.length === 2) {
    scrollers.forEach((src, idx) => {
      const dst = scrollers[1 - idx];
      src.addEventListener('scroll', () => {
        if (syncingScroll) return;
        const maxSrc = src.scrollHeight - src.clientHeight;
        const maxDst = dst.scrollHeight - dst.clientHeight;
        if (maxSrc <= 0 || maxDst <= 0) return;
        syncingScroll = true;
        dst.scrollTop = (src.scrollTop / maxSrc) * maxDst;
        requestAnimationFrame(() => { syncingScroll = false; });
      }, { passive: true });
    });
  }

  if (fresh) {
    lastScrollToken = target.token;
    const pane = App.isSplit ? App.focusedPane : 'left';
    const scroller = panes.querySelector(`.pane[data-pane="${pane}"] .scroll`);
    const area = panes.querySelector(`.pane[data-pane="${pane}"] textarea.editor-text`);
    const mark = area && area.parentElement.querySelector('.editor-back mark.current');
    if (mark) {
      area.scrollTop = Math.max(0, mark.offsetTop - area.clientHeight / 2);
      area.parentElement.querySelector('.editor-back').scrollTop = area.scrollTop;
    }
    if (scroller) {
      const el = (target.match && scroller.querySelector('mark.current')) || scroller.querySelector(`[data-unit="${target.unit}"]`);
      if (el) el.scrollIntoView({ block: 'center' });
    }
  }
}

function updatePaneFocus() {
  document.querySelectorAll('.pane').forEach((p) => {
    const header = p.querySelector('.pane-header');
    if (header) header.classList.toggle('focused', App.focusedPane === p.dataset.pane);
  });
}

function buildPane(pane, target) {
  const doc = App.doc(pane);
  const el = h('div', { class: 'pane', dataset: { pane }, onpointerdown: () => App.focus(pane) });
  if (App.isSplit) el.append(paneHeader(pane, doc));
  if (doc) {
    if (App.changedOnDisk.has(doc.id)) el.append(changedBanner(doc));
    el.append(buildContent(doc, pane, target), statusBar(doc));
  } else {
    el.append(placeholder(pane));
  }
  return el;
}

function paneHeader(pane, doc) {
  const trigger = h('button', {
    class: 'pane-pick',
    onclick: (e) => Menus.below(e.currentTarget, [
      ...App.documents.map((d) => ({ label: d.name, action: () => App.assign(d.id, pane) })),
      { separator: true },
      { label: t('Открыть файл…'), action: () => { App.focus(pane); openFiles(); } },
    ]),
  }, doc ? typeIcon(doc.type, 14) : icon('doc', 14), h('span', { class: 'ellipsis' }, doc ? doc.name : t('Выберите файл')), icon('down', 12));
  return h('div', { class: 'pane-header' + (App.focusedPane === pane ? ' focused' : '') },
    trigger, h('span', { class: 'grow' }),
    pane === 'right' ? h('button', { class: 'plain', title: t('Закрыть правую панель'), onclick: () => App.toggleSplit() }, icon('x', 14)) : null);
}

function changedBanner(doc) {
  return h('div', { class: 'banner' },
    icon('refresh', 16), h('span', { class: 'grow' }, t('Файл изменён на диске.')),
    App.isDirty(doc) ? h('button', { class: 'plain link', onclick: () => App.compareWithDisk(doc.id) }, t('Сравнить…')) : null,
    h('button', { class: 'plain link', onclick: () => App.refresh(doc.id) }, t('Обновить  ⌘R')),
    h('button', { class: 'plain link', onclick: () => App.ignoreChange(doc.id) }, t('Не сейчас')));
}

function placeholder(pane) {
  return h('div', { class: 'placeholder' },
    icon('rightPane', 32),
    h('div', null, t('Выберите файл для этой панели')),
    h('div', { class: 'small muted center' }, t('Откройте его из списка слева с зажатым ⌥ или выберите во вкладках.')),
    h('button', { class: 'btn', onclick: () => { App.focus(pane); openFiles(); } }, t('Открыть файл…')));
}

function lineEndingLabel(doc) {
  const dom = doc.endings?.dominant;
  if (dom === '\r\n') return 'CRLF';
  if (dom === '\r') return 'CR';
  return 'LF';
}

function statusBar(doc) {
  const mins = PROSE.includes(doc.type) && doc.wordCount >= 100 ? Math.max(1, Math.round(doc.wordCount / 200)) : 0;
  const readPart = mins ? ` · ${t('~%d мин', mins)}` : '';
  const tailBtn = doc.type === 'log'
    ? h('button', {
      class: 'tail-chip' + (App.tailDocs.has(doc.id) ? ' on' : ''),
      title: t('Автопрокрутка вниз при обновлении лога'),
      onclick: () => App.toggleTail(doc.id),
    }, 'Tail')
    : null;
  return h('div', { class: 'status', dataset: { doc: doc.id } },
    h('span', null, `${TYPE_TITLES[doc.type]} · ${doc.encoding} · ${lineEndingLabel(doc)}`),
    tailBtn,
    h('span', { class: 'status-cursor' }, ''),
    h('span', null, t('%lld строк · %lld слов', doc.lines.length, doc.wordCount) + readPart));
}

// ---- Content ----------------------------------------------------------------

/** Every pane paints the query; only the focused one marks the current hit. */
function highlightFor(pane) {
  if (!App.isFindVisible || !App.findQuery) return null;
  const isTarget = !App.isSplit || App.focusedPane === pane;
  return { query: App.findQuery, current: isTarget ? App.currentMatch : null };
}

const VIRTUAL_THRESHOLD = 2000;
const VIRTUAL_OVERSCAN = 40;

/** Renders rows into `parent`. Small files render directly; large files (> 2000 rows) use windowed
 *  virtual scrolling so huge logs and CSVs stay under ~200 DOM nodes. */
function fillRows(parent, scroller, total, makeRow, upTo, estRowHeight = 22) {
  if (total <= VIRTUAL_THRESHOLD) {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < total; i++) frag.append(makeRow(i));
    parent.append(frag);
    return;
  }

  const topSpacer = h('div', { class: 'v-spacer' });
  const body = h('div', { class: 'v-body' });
  const bottomSpacer = h('div', { class: 'v-spacer' });
  parent.append(topSpacer, body, bottomSpacer);

  let rowHeight = estRowHeight;
  let lastStart = -1;
  let lastEnd = -1;
  let raf = 0;

  const paint = (forceStart) => {
    raf = 0;
    if (!scroller.isConnected) return;
    const viewH = scroller.clientHeight || 600;
    const scrollTop = forceStart != null ? forceStart * rowHeight : scroller.scrollTop;
    const visible = Math.ceil(viewH / rowHeight);
    const start = Math.max(0, Math.floor(scrollTop / rowHeight) - VIRTUAL_OVERSCAN);
    const end = Math.min(total, start + visible + VIRTUAL_OVERSCAN * 2);
    if (start === lastStart && end === lastEnd) return;
    lastStart = start;
    lastEnd = end;

    topSpacer.style.height = start * rowHeight + 'px';
    bottomSpacer.style.height = Math.max(0, total - end) * rowHeight + 'px';
    const frag = document.createDocumentFragment();
    for (let i = start; i < end; i++) frag.append(makeRow(i));
    body.replaceChildren(frag);

    if (body.firstElementChild) {
      const measured = body.firstElementChild.getBoundingClientRect().height;
      if (measured > 8 && Math.abs(measured - rowHeight) > 1) {
        rowHeight = measured;
        topSpacer.style.height = start * rowHeight + 'px';
        bottomSpacer.style.height = Math.max(0, total - end) * rowHeight + 'px';
      }
    }
  };

  scroller.addEventListener('scroll', () => {
    if (!raf) raf = requestAnimationFrame(() => paint());
  }, { passive: true });

  const initialRow = upTo > 0 ? Math.max(0, upTo - 10) : 0;
  paint(initialRow);
  if (upTo > 0) {
    setTimeout(() => {
      if (!scroller.isConnected) return;
      scroller.scrollTop = Math.max(0, upTo * rowHeight - (scroller.clientHeight || 600) / 2);
      paint();
    }, 0);
  }
}

function buildContent(doc, pane, target) {
  const size = Prefs.values.fontSize;
  if (App.mode === 'edit') return editorView(doc, pane, size - 2);
  const hl = highlightFor(pane);
  const scroller = h('div', { class: 'scroll', dataset: { key: `${doc.id}:${App.mode}` } });
  const upTo = target ? target.unit : 0;
  const isTargetPane = !App.isSplit || App.focusedPane === pane;
  const unitHint = isTargetPane ? upTo : 0;

  if (App.mode === 'source') {
    scroller.append(sourceView(doc, scroller, size - 2, hl, unitHint));
  } else if (doc.csv) {
    scroller.append(csvView(doc, scroller, size - 1, hl, unitHint));
  } else if (doc.type === 'markdown') {
    scroller.append(h('div', { class: 'reading' }, markdownView(App.blocksFor(doc), size, hl, doc, pane)));
  } else {
    const wrap = h('div', { class: 'reading plain-text' });
    const mono = Syntax.hasHighlighting(doc.type);
    wrap.style.fontFamily = mono ? 'var(--mono-font)' : 'var(--reading-font)';
    wrap.style.fontSize = size + 'px';
    wrap.style.lineHeight = '1.55';
    scroller.append(wrap);
    fillRows(wrap, scroller, doc.lines.length, (i) => {
      const row = h('div', { class: 'line', dataset: { unit: i } });
      if (doc.lines[i]) Syntax.render(doc.lines[i], doc.type, row, doc.syntaxStates.length ? doc.syntaxStates[i] : 0);
      else row.append(' ');
      Searcher.paint(row, hl, i, 0);
      if (PROSE.includes(doc.type)) paintTags(row);
      return row;
    }, unitHint, Math.round(size * 1.55));
  }
  return scroller;
}

/** Plain-text editor. The draft lives in App.drafts, so re-rendering the pane never loses typed text. */
const editorMemory = new Map(); // document id -> {start, end, top, focused}

function rememberEditors() {
  const open = new Set(App.documents.map((doc) => doc.id));
  document.querySelectorAll('textarea.editor-text').forEach((ta) => {
    if (!open.has(ta.dataset.doc)) return;
    editorMemory.set(ta.dataset.doc, {
      start: ta.selectionStart, end: ta.selectionEnd, top: ta.scrollTop, focused: document.activeElement === ta,
    });
  });
}

// Spelling is checked in prose (PROSE_TYPES); in source code and data files every identifier would be an "error".

/** Undo / redo stacks per document: the browser merges a whole run of typing into one step, so the editor keeps its own. */
const editorHistory = new Map(); // document id -> {undo, redo, last, kind, space, time}
const HISTORY_LIMIT = 4 * 1024 * 1024; // Лимит снимков в кодовых единицах UTF-16 на каждый стек.

function pushHistorySnapshot(stack, snapshot) {
  let size = snapshot.value.length;
  if (size > HISTORY_LIMIT) { stack.length = 0; return; }
  let keepFrom = stack.length;
  while (keepFrom > 0 && stack.length - keepFrom < 499) {
    size += stack[keepFrom - 1].value.length;
    if (size > HISTORY_LIMIT) break;
    keepFrom--;
  }
  if (keepFrom) stack.splice(0, keepFrom);
  stack.push(snapshot);
}

App.releaseViewState = (id) => {
  editorMemory.delete(id);
  editorHistory.delete(id);
  csvState.delete(id);
  for (const mode of ['reading', 'source', 'edit']) scrollMemory.delete(id + ':' + mode);
};

function historyFor(doc, value) {
  let hst = editorHistory.get(doc.id);
  if (!hst) { hst = { undo: [], redo: [], kind: 0, space: false, time: 0, before: [0, 0] }; editorHistory.set(doc.id, hst); }
  hst.last = value;
  return hst;
}

function editorView(doc, pane, size) {
  const area = h('textarea', {
    class: 'editor-text', dataset: { doc: doc.id }, wrap: 'soft', 'aria-label': doc.name,
    spellcheck: Prefs.values.spellCheck && PROSE_TYPES.includes(doc.type),
  });
  area.style.fontSize = size + 'px';
  area.value = App.textFor(doc);
  // Find hits are painted on a copy of the text behind the (transparent) textarea.
  const back = h('div', { class: 'editor-back', 'aria-hidden': 'true' });
  back.style.fontSize = size + 'px';
  const paintBack = () => {
    const hl = highlightFor(pane);
    const prose = PROSE.includes(doc.type);
    const text = area.value;
    back.replaceChildren();
    const inner = h('div', { class: 'editor-back-inner' });
    back.append(inner);
    if (!hl && !(prose && text.includes('#'))) { inner.append(text + '\n'); return; }
    text.split('\n').forEach((line, i) => {
      const row = h('span', { class: 'eb-line' }, line);
      if (hl) Searcher.paint(row, hl, i, 0);
      if (prose) paintTags(row, 'tag-back');
      inner.append(row, '\n');
    });
  };
  const syncScroll = () => { back.scrollTop = area.scrollTop; };

  // Undo and Save, in the same style as the other buttons; saving and similar events are announced by notifications.
  const revert = h('button', {
    class: 'btn sm', title: t('Отменить последний шаг (⌘Z)'),
    onclick: () => undo(),
  }, icon('undo', 14), t('Отменить'));
  const save = h('button', { class: 'btn sm', title: t('Сохранить (⌘S)'), onclick: () => App.save(doc.id) }, icon('download', 14), t('Сохранить'));
  const bar = h('div', { class: 'edit-bar' }, h('span', { class: 'grow' }), revert, save);
  const hst = historyFor(doc, area.value);
  const sync = () => { revert.disabled = !hst.undo.length; save.disabled = !App.isDirty(doc); };
  // A new step starts at every word, after a pause, when switching between typing and deleting, and for paste or Return.
  const recordStep = () => {
    const before = hst.last;
    if (area.value === before) return;
    // What changed, read from the text itself: the common start and end of the old and new text.
    let prefix = 0;
    while (prefix < before.length && prefix < area.value.length && before[prefix] === area.value[prefix]) prefix++;
    let suffix = 0;
    while (suffix < before.length - prefix && suffix < area.value.length - prefix
      && before[before.length - 1 - suffix] === area.value[area.value.length - 1 - suffix]) suffix++;
    const removed = before.length - prefix - suffix;
    const added = area.value.length - prefix - suffix;
    const data = area.value.slice(prefix, prefix + added);
    const isSpace = added === 1 && /[ \t]/.test(data);
    const kind = added === 1 && removed === 0 && data !== '\n' ? 1 : (added === 0 && removed > 0 ? 2 : 3);
    const now = Date.now();
    const fresh = kind !== hst.kind || kind === 3 || (kind === 1 && hst.space && !isSpace) || now - hst.time > 1000 || !hst.undo.length;
    if (fresh) pushHistorySnapshot(hst.undo, { value: before, start: prefix + removed, end: prefix + removed });
    hst.redo.length = 0;
    hst.kind = kind; hst.space = isSpace; hst.time = now; hst.last = area.value;
  };
  const applyHistory = (from, to) => {
    const snap = from.pop();
    if (!snap) return;
    pushHistorySnapshot(to, { value: area.value, start: area.selectionStart, end: area.selectionEnd });
    area.value = snap.value;
    area.setSelectionRange(snap.start, snap.end);
    hst.last = area.value; hst.kind = 0; hst.time = 0;
    App.setDraft(doc, area.value);
    sync(); paintBack(); renderFind();
    area.focus();
  };
  const undo = () => applyHistory(hst.undo, hst.redo);
  const redo = () => applyHistory(hst.redo, hst.undo);
  sync();

  // Typing `#` lists tags; typing `[[` lists library notes for wikilinks. Up / Down choose, Enter or Tab inserts, Esc closes.
  const suggest = h('div', { class: 'tag-suggest', hidden: true });
  let items = [];
  let suggestKind = 'tag';
  let chosen = 0;
  let from = 0;
  const closeSuggest = () => { suggest.hidden = true; items = []; };
  const paintSuggest = () => suggest.replaceChildren(...items.map((item, i) => h('div', {
    class: 'ts-item' + (i === chosen ? ' on' : ''),
    onmousedown: (e) => { e.preventDefault(); chosen = i; acceptSuggest(); },
  }, suggestKind === 'wikilink' ? `[[${item}]]` : '#' + item)));
  const acceptSuggest = () => {
    if (!items.length) return;
    const item = items[chosen];
    area.setSelectionRange(from, area.selectionStart);
    document.execCommand('insertText', false, suggestKind === 'wikilink' ? item + ']]' : item);
    closeSuggest();
  };
  const updateSuggest = (ev) => {
    if (!PROSE.includes(doc.type) || /^delete/.test((ev && ev.inputType) || 'x') || area.selectionStart !== area.selectionEnd) { closeSuggest(); return; }
    const pos = area.selectionStart;
    const before = area.value.slice(0, pos);
    const wm = /\[\[([^\[\]\n|]*)$/.exec(before);
    if (wm && doc.type === 'markdown') {
      const typed = wm[1].toLowerCase();
      suggestKind = 'wikilink';
      items = [...new Set(Library.data.files.map((f) => f.name.replace(/\.[^.]+$/, '')))]
        .filter((x) => x.toLowerCase().includes(typed) && x.toLowerCase() !== typed)
        .sort((a, b) => collator.compare(a, b)).slice(0, 8);
      if (!items.length) { closeSuggest(); return; }
      from = pos - wm[1].length;
    } else {
      const m = new RegExp('(?<![\\p{L}\\p{N}_#&/=:])#([' + TAG_BODY + ']*)$', 'u').exec(before);
      if (!m) { closeSuggest(); return; }
      const typed = m[1].toLowerCase();
      suggestKind = 'tag';
      items = [...new Set([...Library.allTags, ...Library.extractTags(area.value)])]
        .filter((x) => x.toLowerCase().startsWith(typed) && x.toLowerCase() !== typed)
        .sort((a, b) => collator.compare(a, b)).slice(0, 8);
      if (!items.length) { closeSuggest(); return; }
      from = pos - typed.length;
    }
    chosen = 0;
    paintSuggest();
    suggest.hidden = false;
    // The caret position is read from the copy of the text behind the textarea (one character before the caret).
    const walker = document.createTreeWalker(back, NodeFilter.SHOW_TEXT);
    let seen = 0;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (seen + n.nodeValue.length >= pos) {
        const range = document.createRange();
        range.setStart(n, Math.max(0, pos - seen - 1));
        range.setEnd(n, pos - seen);
        const r = range.getBoundingClientRect();
        suggest.style.left = Math.min(r.right, innerWidth - 220) + 'px';
        suggest.style.top = Math.min(r.bottom + 2, innerHeight - 200) + 'px';
        break;
      }
      seen += n.nodeValue.length;
    }
  };

  area.addEventListener('input', (e) => {
    recordStep();
    App.setDraft(doc, area.value);
    sync();
    paintBack();
    if (App.isFindVisible && App.findQuery) renderFind();
    updateSuggest(e);
  });
  area.addEventListener('blur', closeSuggest);
  area.addEventListener('keydown', (e) => {
    if (suggest.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      chosen = (chosen + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      paintSuggest();
    } else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); acceptSuggest(); }
    else if (e.key === 'Escape') { e.stopPropagation(); closeSuggest(); }
  }, true);
  area.addEventListener('scroll', syncScroll);
  area.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.altKey && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
      e.preventDefault();
      document.execCommand('insertText', false, '\t');
    }
  });
  const updateCursor = () => {
    const pos = area.selectionStart || 0;
    const before = area.value.slice(0, pos);
    const nl = before.lastIndexOf('\n');
    const line = (before.match(/\n/g) || []).length + 1;
    const col = pos - nl;
    const slot = area.closest('.pane')?.querySelector('.status-cursor');
    if (slot) slot.textContent = t('Стр %d, Кол %d', line, col);
    if (App.ui.typewriter) {
      const lineH = parseFloat(getComputedStyle(area).lineHeight) || (size * 1.55);
      const targetTop = Math.max(0, (line - 1) * lineH - area.clientHeight / 2);
      area.scrollTop = targetTop;
      syncScroll();
    }
  };
  area.addEventListener('keyup', updateCursor);
  area.addEventListener('click', updateCursor);
  area.addEventListener('input', updateCursor);
  setTimeout(updateCursor, 0);
  area.addEventListener('pointerdown', () => App.focus(pane));

  const saved = editorMemory.get(doc.id);
  if (saved) {
    // The textarea is not in the document yet; restore once it is.
    setTimeout(() => {
      if (!area.isConnected) return;
      area.setSelectionRange(saved.start, saved.end);
      area.scrollTop = saved.top;
      syncScroll();
      if (saved.focused) area.focus();
    }, 0);
  } else if (!App.isSplit || App.focusedPane === pane) {
    setTimeout(() => { if (area.isConnected) area.focus(); }, 0);
  }
  paintBack();
  let formatBar = null;
  if (doc.type === 'markdown') {
    const applyWrap = (before, after, placeholder) => {
      area.focus();
      const s = area.selectionStart;
      const e = area.selectionEnd;
      const sel = area.value.slice(s, e) || placeholder;
      const next = area.value.slice(0, s) + before + sel + after + area.value.slice(e);
      area.value = next;
      area.setSelectionRange(s + before.length, s + before.length + sel.length);
      area.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const applyLinePrefix = (prefix) => {
      area.focus();
      const s = area.selectionStart;
      const lineStart = area.value.lastIndexOf('\n', s - 1) + 1;
      area.value = area.value.slice(0, lineStart) + prefix + area.value.slice(lineStart);
      area.setSelectionRange(s + prefix.length, s + prefix.length);
      area.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const fbtn = (label, title, action) => h('button', {
      class: 'fmt-btn', title, onmousedown: (e) => e.preventDefault(), onclick: action,
    }, label);
    formatBar = h('div', { class: 'format-bar' },
      fbtn('H1', t('Заголовок'), () => applyLinePrefix('# ')),
      fbtn('H2', t('Подзаголовок'), () => applyLinePrefix('## ')),
      h('span', { class: 'fmt-sep' }),
      fbtn(h('strong', null, 'B'), t('Жирный'), () => applyWrap('**', '**', t('текст'))),
      fbtn(h('em', null, 'I'), t('Курсив'), () => applyWrap('*', '*', t('текст'))),
      fbtn(h('s', null, 'S'), t('Зачёркнутый'), () => applyWrap('~~', '~~', t('текст'))),
      fbtn('<>', t('Моноширинный'), () => applyWrap('`', '`', 'code')),
      h('span', { class: 'fmt-sep' }),
      fbtn('•', t('Список'), () => applyLinePrefix('- ')),
      fbtn('☐', t('Список задач'), () => applyLinePrefix('- [ ] ')),
      fbtn('❝', t('Цитата'), () => applyLinePrefix('> ')),
      h('span', { class: 'fmt-sep' }),
      fbtn('[[ ]]', t('Ссылка на заметку'), () => applyWrap('[[', ']]', t('Заметка'))),
      fbtn('⊞', t('Таблица'), () => applyWrap('\n| Col 1 | Col 2 |\n| --- | --- |\n| ', ' |  |\n', 'A')));
  }
  return h('div', { class: 'editor' }, bar, formatBar, h('div', { class: 'editor-wrap' }, back, area, suggest));
}

function sourceView(doc, scroller, size, hl, upTo) {
  const marked = new Set(Library.bookmarks(doc.libraryID));
  const showNumbers = Prefs.values.showLineNumbers;
  const box = h('div', { class: 'source' + (showNumbers ? '' : ' no-gutter') });
  box.style.fontSize = size + 'px';
  fillRows(box, scroller, doc.lines.length, (i) => {
    const code = h('div', { class: 'code' });
    if (doc.lines[i]) Syntax.render(doc.lines[i], doc.type, code, doc.syntaxStates.length ? doc.syntaxStates[i] : 0);
    else code.append('​');
    if (doc.type === 'markdown' && doc.lines[i].startsWith('#')) code.classList.add('md-head');
    Searcher.paint(code, hl, i, 0);
    if (PROSE.includes(doc.type)) paintTags(code);
    const row = h('div', { class: 'row', dataset: { unit: i } });
    if (showNumbers) {
      const n = i + 1;
      row.append(h('div', {
        class: 'gutter' + (marked.has(n) ? ' bookmarked' : ''),
        dataset: { line: n },
        title: marked.has(n) ? t('Убрать закладку') : t('Поставить закладку'),
        onclick: () => { Library.toggleBookmark(doc.libraryID, n); syncBookmarks(); notify(marked.has(n) ? t('Закладка убрана.') : t('Закладка добавлена: строка %lld.', n), 'bookmark'); },
      }, h('span', null, n)));
    }
    row.append(code);
    return row;
  }, upTo);
  return box;
}

const csvState = new Map(); // doc.id -> { sortCol: null|number, asc: boolean, filter: string }

function csvView(doc, scroller, size, hl, upTo) {
  const table = doc.csv;
  const charWidth = size * 0.62;
  const st = csvState.get(doc.id) || { sortCol: null, asc: true, filter: '' };
  csvState.set(doc.id, st);

  const box = h('div', { class: 'csv' });
  box.style.fontSize = size + 'px';
  const q = hl ? hl.query : '';

  const makeRow = (index, isHeader) => {
    const row = table.rows[index];
    const hits = q ? Searcher.ranges(q, row.line).map((r) => r[1]) : [];
    const el = h('div', { class: 'csv-row' + (isHeader ? ' head' : index % 2 === 0 ? ' alt' : ''), dataset: { unit: index } });
    table.widths.forEach((width, col) => {
      const text = col < row.cells.length ? row.cells[col] : '';
      const offset = col < row.starts.length ? hits.filter((e) => e <= row.starts[col]).length : 0;
      const arrow = isHeader && st.sortCol === col ? (st.asc ? ' ▲' : ' ▼') : '';
      const cell = h('div', {
        class: 'csv-cell' + (isHeader ? ' sortable' : ''),
        onclick: isHeader ? () => {
          if (st.sortCol === col) {
            if (st.asc) st.asc = false;
            else { st.sortCol = null; st.asc = true; }
          } else {
            st.sortCol = col;
            st.asc = true;
          }
          App.render(['main']);
        } : null,
      }, (text || ' ') + arrow);
      cell.style.width = width * charWidth + 8 + 'px';
      if (!isHeader) Searcher.paint(cell, hl, index, offset);
      el.append(cell);
    });
    return el;
  };

  if (table.rows.length > 0) {
    const totalBody = Math.max(0, table.rows.length - 1);
    let indices = [];
    const needle = st.filter.trim().toLowerCase();
    for (let i = 1; i < table.rows.length; i++) {
      if (!needle || table.rows[i].line.toLowerCase().includes(needle)) indices.push(i);
    }
    if (st.sortCol != null) {
      const col = st.sortCol;
      const dir = st.asc ? 1 : -1;
      indices.sort((ia, ib) => {
        const a = (table.rows[ia].cells[col] || '').trim();
        const b = (table.rows[ib].cells[col] || '').trim();
        const na = Number(a), nb = Number(b);
        if (a !== '' && b !== '' && !Number.isNaN(na) && !Number.isNaN(nb)) return (na - nb) * dir;
        return collator.compare(a, b) * dir;
      });
    }

    const filterInput = h('input', {
      type: 'text',
      class: 'csv-filter-in',
      value: st.filter,
      placeholder: t('Фильтр строк CSV…'),
      oninput: (e) => { st.filter = e.target.value; App.render(['main']); },
    });
    const countLabel = h('span', { class: 'muted small' }, `${indices.length} / ${totalBody}`);
    const clearBtn = st.filter || st.sortCol != null
      ? h('button', { class: 'plain small', onclick: () => { st.filter = ''; st.sortCol = null; st.asc = true; App.render(['main']); } }, t('Сбросить'))
      : null;
    box.append(h('div', { class: 'csv-tools' }, filterInput, countLabel, clearBtn));

    box.append(makeRow(0, true));
    const body = h('div', { class: 'csv-body' });
    box.append(body);
    fillRows(body, scroller, indices.length, (k) => makeRow(indices[k], false), Math.max(0, upTo - 1), Math.round(size * 1.9));
  }
  return box;
}

function markdownView(blocks, size, hl, doc, pane, imageLoads) {
  const box = h('div', { class: 'md' + (pane && blocks.length > 300 ? ' md-long' : '') });
  box.style.fontSize = size + 'px';
  box.style.setProperty('--gap', size * 0.9 + 'px');
  const hs = Prefs.values.headingSpacing;
  const query = hl?.query;
  const imageRequests = new Map();
  const loadImage = doc && window.api.readMarkdownImage ? (url, show) => {
    // Ссылки с внешними схемами остаются текстом и не передаются в процесс чтения файлов.
    if (!url || /^(?:[a-z][a-z0-9+.-]*:|[\\/])/i.test(url)) return;
    if (!imageRequests.has(url)) imageRequests.set(url, window.api.readMarkdownImage(doc.path, url));
    const load = imageRequests.get(url).then(show, () => {});
    if (imageLoads) imageLoads.push(load);
  } : null;

  const inline = (parent, text, unit, offset) => {
    inlineToDom(parseInline(text), parent, loadImage);
    Searcher.paint(parent, hl, unit, offset);
    paintTags(parent);
    return parent;
  };

  box.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a.wikilink, a.fn-ref')) e.stopPropagation();
  });
  box.addEventListener('click', (e) => {
    const fn = e.target.closest('a.fn-ref');
    if (fn) {
      e.preventDefault();
      const target = box.querySelector(`.blk.footnote[data-fn="${CSS.escape(fn.dataset.fn)}"]`);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const wl = e.target.closest('a.wikilink');
    if (!wl) return;
    e.preventDefault();
    const target = Library.resolveWikilink(wl.dataset.wikilink);
    if (target) {
      if (pane && !e.altKey) App.focus(pane);
      App.openLibraryFile(target.id, e.altKey);
    } else notify(t('Файл не найден: «%@».', wl.dataset.wikilink), 'warning');
  });

  blocks.forEach((block, unit) => {
    const offsets = query ? Searcher.offsets(block, query) : [];
    const wrap = h('div', { class: 'blk ' + block.type, dataset: { unit } });
    switch (block.type) {
      case 'frontmatter': {
        const card = h('div', { class: 'frontmatter-card' });
        for (const { key, value } of block.fields) {
          card.append(h('div', { class: 'fm-row' },
            h('span', { class: 'fm-key' }, key),
            h('span', { class: 'fm-val' }, value)));
        }
        wrap.append(card);
        break;
      }
      case 'heading': {
        const scale = [1.9, 1.55, 1.3, 1.15, 1.05, 1.0][block.level - 1];
        wrap.style.fontSize = size * scale + 'px';
        wrap.style.paddingTop = size * (block.level <= 2 ? 0.5 : 0.25) * hs + 'px';
        wrap.style.paddingBottom = size * 0.15 * hs + 'px';
        inline(wrap, block.text, unit, offsets[0]);
        break;
      }
      case 'paragraph': inline(wrap, block.text, unit, offsets[0]); break;
      case 'bullets':
      case 'numbered':
        block.items.forEach((item, i) => {
          const task = block.tasks?.get(i);
          const marker = task && pane
            ? h('input', { class: 'md-task', type: 'checkbox', checked: task.checked,
              'aria-label': plain(item) || t('Готово'),
              onpointerdown: (event) => event.stopPropagation(),
              onchange: async (event) => {
                const checkbox = event.currentTarget;
                checkbox.disabled = true;
                App.focus(pane);
                try { await App.setTaskChecked(doc, task.line, checkbox.checked); }
                finally {
                  if (checkbox.isConnected) { checkbox.checked = task.checked; checkbox.disabled = false; }
                }
              } })
            : h('span', { class: 'marker' }, task ? (task.checked ? '☑' : '☐')
              : block.type === 'bullets' ? '•' : `${i + 1}.`);
          wrap.append(h('div', { class: 'li' }, marker, inline(h('span', { class: 'li-text' }), item, unit, offsets[i])));
        });
        break;
      case 'code': {
        const lang = fenceType(block.lang);
        const copyBtn = h('button', {
          class: 'code-copy',
          onclick: () => {
            navigator.clipboard.writeText(block.code || '');
            copyBtn.textContent = t('Скопировано');
            setTimeout(() => { copyBtn.textContent = t('Копировать'); }, 1400);
          },
        }, t('Копировать'));
        const head = h('div', { class: 'code-head' },
          h('span', { class: 'code-lang' }, block.lang || ''),
          copyBtn);
        const pre = h('pre', null, lang ? null : (block.code || ' '));
        if (lang) Syntax.renderBlock(block.code || ' ', lang, pre);
        Searcher.paint(pre, hl, unit, offsets[0]);
        paintTags(pre);
        wrap.append(head, pre);
        break;
      }
      case 'quote':
        wrap.append(h('div', { class: 'bar' }), inline(h('div', { class: 'quote-text' }), block.text, unit, offsets[0]));
        break;
      case 'callout':
        wrap.classList.add('callout-' + (block.kind || 'NOTE').toLowerCase());
        wrap.append(
          h('div', { class: 'callout-title' }, block.kind || 'NOTE'),
          inline(h('div', { class: 'callout-body' }), block.text, unit, offsets[0]));
        break;
      case 'footnote':
        wrap.dataset.fn = block.id;
        wrap.append(
          h('span', { class: 'fn-id' }, `[${block.id}]`),
          inline(h('span', { class: 'fn-body' }), block.text, unit, offsets[0]));
        break;
      case 'rule': wrap.append(h('hr')); break;
      case 'table': {
        // Cell order matches Searcher.segments: header first, then rows left to right.
        let offsetIndex = 0;
        const head = h('tr', null, block.header.map((c) => inline(h('th'), c, unit, offsets[offsetIndex++])));
        const body = block.rows.map((row) => h('tr', null, row.map((c) => inline(h('td'), c, unit, offsets[offsetIndex++]))));
        wrap.append(h('table', null, h('thead', null, head), h('tbody', null, body)));
        break;
      }
    }
    box.append(wrap);
  });

  if (pane) {
    const backlinks = Library.backlinksFor(doc);
    if (backlinks.length) {
      box.append(h('div', { class: 'backlinks' },
        h('div', { class: 'backlinks-title' }, t('Обратные ссылки') + ` (${backlinks.length})`),
        h('div', { class: 'backlinks-list' }, ...backlinks.map((f) => h('button', {
          class: 'backlink-chip',
          onpointerdown: (e) => e.stopPropagation(),
          onclick: (e) => {
            if (!e.altKey) App.focus(pane);
            App.openLibraryFile(f.id, e.altKey);
          },
        }, typeIcon(fileTypeOf(f.path), 13), h('span', null, f.name))))));
    }
  }
  return box;
}

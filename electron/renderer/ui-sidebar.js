/* Sidebar, tags, folders and smart folders. */

// ---- Sidebar ---------------------------------------------------------------

const SidebarUI = {
  query: '',
  tags: [], // selected tags: the list shows the files that carry all of them
  isNaming: false,
  newName: '',
  nameError: null,
  pendingMove: null,
  renamingID: null,
  renameText: '',
  targetedFolder: null,
  focusName: false,
};

const SECTIONS = [
  { id: 'files', icon: 'folder', title: () => t('Файлы') },
  { id: 'recent', icon: 'clock', title: () => t('Недавние') },
  { id: 'favorites', icon: 'star', title: () => t('Избранное') },
];

function buildSidebarFrame() {
  const side = $('sidebar');
  side.replaceChildren(
    h('div', { class: 'side-top' },
      h('div', { class: 'filter' },
        icon('search', 14),
        h('input', {
          id: 'filter-input', type: 'text', placeholder: t('Поиск файлов'), spellcheck: false,
          oninput: (e) => { SidebarUI.query = e.target.value; renderSidebarList(); renderFilterClear(); },
        }),
        h('button', { id: 'filter-clear', class: 'plain', hidden: true, onclick: () => {
          SidebarUI.query = ''; $('filter-input').value = ''; renderSidebarList(); renderFilterClear();
        } }, icon('xCircle', 14))),
      h('button', { class: 'plain sq', id: 'side-add', title: t('Создать или открыть'), onclick: (e) => openCreateMenu(e.currentTarget) }, icon('plus', 17))),
    h('div', { class: 'side-seg', id: 'side-seg' }),
    h('div', { id: 'side-list', class: 'side-list' }),
    h('div', { id: 'tag-panel', class: 'tag-panel' }),
    h('div', { id: 'side-footer', class: 'side-footer' }),
  );
  const list = $('side-list');
  list.addEventListener('dragover', (e) => {
    if (App.ui.sidebarSection === 'files' && e.dataTransfer.types.includes('application/x-grizzly-file')) e.preventDefault();
  });
  list.addEventListener('drop', (e) => {
    const id = e.dataTransfer.getData('application/x-grizzly-file');
    if (id && App.ui.sidebarSection === 'files' && !e.defaultPrevented) { e.preventDefault(); dropFile(id, null); }
  });
}

function renderFilterClear() { $('filter-clear').hidden = !SidebarUI.query; }

/** The "+" menu: everything that creates or opens (it replaced a row of icon buttons). */
function openCreateMenu(anchor) {
  Menus.below(anchor, [
    { label: t('Новый файл'), action: () => runCommand('newFile') },
    { label: t('Открыть файл или папку…'), action: () => openFiles() },
    { separator: true },
    { label: t('Новая папка'), action: () => { App.ui.sidebarSection = 'files'; SidebarUI.pendingMove = null; App.render(['sidebar']); beginNaming(); } },
    { label: t('Новая смарт-папка…'), action: () => openSmartFolderDialog(null) },
    { label: t('Сохранить как… (Ctrl+Shift+S)'), disabled: App.documents.length === 0, action: () => runCommand('saveAs') },
  ]);
}

function renderSidebarFooter() {
  const footer = $('side-footer');
  if (!footer) return;
  footer.replaceChildren(
    h('button', {
      class: 'side-foot-btn',
      title: t('Настройки (⌘,)'),
      onclick: () => openSettings(),
    }, icon('gear', 15), h('span', { class: 'ellipsis' }, t('Настройки'))),
    h('button', {
      class: 'side-foot-btn',
      title: t('Справка и FAQ'),
      onclick: () => openFaq(),
    }, icon('help', 15), h('span', { class: 'ellipsis' }, t('FAQ'))),
  );
}

function renderSidebar() {
  const seg = $('side-seg');
  seg.replaceChildren(...SECTIONS.map((s) => h('button', {
    class: App.ui.sidebarSection === s.id ? 'on' : '', title: s.title(),
    onclick: () => { App.ui.sidebarSection = s.id; SidebarUI.tags = []; cancelNaming(); App.render(['sidebar']); },
  }, s.title())));
  renderSidebarList();
  renderTagPanel();
  renderSidebarFooter();
}

// ---- Tags ----------------------------------------------------------------------

/** A small text question as an in-app dialog (Electron has no prompt()). Resolves to the text, or null when cancelled. */
function askText(title, initial, confirmLabel) {
  return new Promise((resolve) => {
    const root = $('overlay-root');
    const done = (value) => { back.remove(); resolve(value); };
    const input = h('input', {
      class: 'text-input', type: 'text', value: initial || '', spellcheck: false,
      onkeydown: (e) => {
        if (e.key === 'Enter') done(input.value.trim() || null);
        else if (e.key === 'Escape') { e.stopPropagation(); done(null); }
      },
    });
    const back = h('div', { class: 'modal-back modal-ask', onmousedown: (e) => { if (e.target === e.currentTarget) done(null); } },
      h('div', { class: 'dialog small' },
        h('div', { class: 'dialog-title' }, title),
        h('div', { class: 'dialog-body' }, input),
        h('div', { class: 'dialog-actions' },
          h('button', { class: 'btn', onclick: () => done(null) }, t('Отмена')),
          h('button', { class: 'btn primary', onclick: () => done(input.value.trim() || null) }, confirmLabel))));
    root.append(back);
    input.focus();
    input.select();
  });
}

const isSelectedTag = (tag) => SidebarUI.tags.some((x) => Library.sameTag(x, tag));

function toggleTagSelection(tag) {
  SidebarUI.tags = isSelectedTag(tag) ? SidebarUI.tags.filter((x) => !Library.sameTag(x, tag)) : [...SidebarUI.tags, tag];
  App.render(['sidebar']);
}

/** A click on a #tag inside a document: the sidebar lists the files with that tag. */
function showTag(tag) {
  SidebarUI.tags = [tag];
  App.ui.sidebarSection = 'files';
  App.ui.sidebarVisible = true;
  applySidebarVisibility();
  App.render(['sidebar']);
}

/** A yes / no question as an in-app dialog. Resolves to true when confirmed. */
function askConfirm(title, body, confirmLabel) {
  return new Promise((resolve) => {
    const done = (v) => { back.remove(); resolve(v); };
    const back = h('div', { class: 'modal-back modal-ask', onmousedown: (e) => { if (e.target === e.currentTarget) done(false); } },
      h('div', { class: 'dialog small' },
        h('div', { class: 'dialog-title' }, title),
        h('div', { class: 'dialog-body' }, body),
        h('div', { class: 'dialog-actions btn-row' },
          h('button', { class: 'btn', onclick: () => done(false) }, t('Отмена')),
          h('button', { class: 'btn primary', onclick: () => done(true) }, confirmLabel))));
    $('overlay-root').append(back);
  });
}

/** A multi-choice in-app dialog. Each button is { label, value, primary? }. Resolves to value or null on backdrop click. */
function askChoice(title, body, buttons) {
  return new Promise((resolve) => {
    const done = (v) => { back.remove(); resolve(v); };
    const back = h('div', { class: 'modal-back modal-ask', onmousedown: (e) => { if (e.target === e.currentTarget) done(null); } },
      h('div', { class: 'dialog small' },
        h('div', { class: 'dialog-title' }, title),
        h('div', { class: 'dialog-body' }, body),
        h('div', { class: 'dialog-actions btn-row' },
          ...buttons.map((b) => h('button', { class: b.primary ? 'btn primary' : 'btn', onclick: () => done(b.value) }, b.label)))));
    $('overlay-root').append(back);
  });
}

async function newTag(forFile) {
  const name = await askText(t('Новый тег'), '', t('Создать'));
  const tag = name && Library.createTag(name);
  if (!tag) return;
  if (forFile && !Library.hasTag(forFile, tag)) Library.toggleTag(forFile, tag);
  else if (!forFile) { SidebarUI.tags = [tag]; App.render(['sidebar']); }
  notify(t('Тег создан: #%@', tag), 'tag');
}

/** Rewrites `#old` in the text of the files that use it (RTF is left out). Returns the names that could not be changed. */
async function rewriteTag(old, next) {
  const skipped = [];
  for (const file of Library.data.files.filter((f) => f.inlineTags.some((x) => Library.sameTag(x, old)) && fileTypeOf(f.path) !== 'rtf')) {
    const doc = App.documents.find((d) => d.libraryID === file.id);
    if (doc && App.isDirty(doc)) { skipped.push(file.name); continue; }
    const loaded = await window.api.readFile(file.path);
    if (!loaded.ok) { skipped.push(file.name); continue; }
    const updated = Library.replaceTag(old, next, loaded.text);
    if (updated === loaded.text) continue;
    const res = await window.api.writeFile(file.path, updated, loaded.encoding);
    if (!res.ok) { skipped.push(file.name); continue; }
    if (doc) await App.reload(doc.id); else Library.setInlineTags(file.id, Library.extractTags(updated));
  }
  if (skipped.length) App.fail(t('Не удалось изменить файлы: %@. Сохраните или отмените правки в них и повторите.', skipped.join(', ')));
}

const filesWithTagText = (tag) => Library.data.files.filter((f) => f.inlineTags.some((x) => Library.sameTag(x, tag)) && fileTypeOf(f.path) !== 'rtf').length;

async function renameTag(tag) {
  const name = await askText(t('Переименовать тег'), tag, t('Переименовать'));
  const next = name && Library.cleanTag(name);
  if (!next || next === tag) return;
  const n = filesWithTagText(tag);
  if (n && !(await askConfirm(t('Переименовать #%@ в #%@?', tag, next), t('Тег записан в тексте файлов (%lld). Он будет изменён и там.', n), t('Переименовать')))) return;
  await rewriteTag(tag, next);
  Library.renameTag(tag, next);
  SidebarUI.tags = SidebarUI.tags.map((x) => (Library.sameTag(x, tag) ? next : x));
  App.render(['sidebar']);
  notify(t('Тег переименован: #%@', next), 'tag');
}

async function deleteTag(tag) {
  const n = filesWithTagText(tag);
  if (!(await askConfirm(t('Удалить тег #%@?', tag),
    n ? t('Тег будет убран из списка и из текста файлов (%lld).', n) : t('Тег будет убран из списка и у всех файлов.'), t('Удалить тег')))) return;
  await rewriteTag(tag, null);
  Library.deleteTag(tag);
  SidebarUI.tags = SidebarUI.tags.filter((x) => !Library.sameTag(x, tag));
  App.render(['sidebar']);
  notify(t('Тег удалён: #%@', tag), 'tag');
}

/** Bottom of the sidebar, like the tag browser in Apple Notes: "All Tags" plus a chip per tag; several selected tags
 *  show the files that carry all of them. Tags are the #words written in the files. */
function renderTagPanel() {
  const panel = $('tag-panel');
  if (!panel) return;
  const tags = Library.allTags;
  const chip = (label, on, count, onclick, tag) => h('button', {
    class: 'chip' + (on ? ' on' : ''), onclick,
    oncontextmenu: tag ? (e) => Menus.at(e, [
      { label: t('Переименовать…'), action: () => renameTag(tag) },
      { label: t('Удалить тег'), danger: true, action: () => deleteTag(tag) },
    ]) : null,
  }, h('span', { class: 'ellipsis' }, label), count == null ? null : h('span', { class: 'chip-count' }, count));
  panel.replaceChildren(
    h('div', { class: 'tag-head' }, icon('tag', 13), h('span', { class: 'grow' }, t('Теги')),
      h('button', { class: 'plain tag-add', title: t('Новый тег'), onclick: () => newTag(null) }, icon('plus', 14))),
    tags.length
      ? h('div', { class: 'chips' },
        chip(t('Все теги'), !SidebarUI.tags.length, null, () => { SidebarUI.tags = []; App.render(['sidebar']); }, null),
        tags.map((tag) => chip('#' + tag, isSelectedTag(tag), Library.filesWithTag(tag).length, () => toggleTagSelection(tag), tag)))
      : h('div', { class: 'small muted' }, t('Напишите #тег в тексте файла, и он появится здесь. Или создайте тег кнопкой +.')));
}

/** By the beginning of the name or of any word in it; "#word" searches the tags the same way. */
function matchesQuery(file) {
  const q = SidebarUI.query.trim();
  if (!q) return true;
  if (q.startsWith('#')) {
    const tag = Library.cleanTag(q);
    const tags = [...file.tags, ...file.inlineTags];
    return tag ? tags.some((x) => Searcher.nameMatches(x, tag)) : tags.length > 0;
  }
  return Searcher.nameMatches(file.name, q);
}
const filtered = (files) => files.filter(matchesQuery);

function renderSidebarList() {
  const list = $('side-list');
  const scroll = list.scrollTop;
  const section = App.ui.sidebarSection;
  const frag = document.createDocumentFragment();

  if (SidebarUI.tags.length) {
    // All files that carry every selected tag, wherever they live in the library.
    const files = Library.filesWithAllTags(SidebarUI.tags);
    frag.append(h('div', { class: 'sec-head' }, h('span', { class: 'ellipsis' }, t('Теги: %@', SidebarUI.tags.map((x) => '#' + x).join(' '))),
      h('button', { class: 'plain link', onclick: () => { SidebarUI.tags = []; App.render(['sidebar']); } }, t('Сбросить'))));
    filtered(files).forEach((f) => frag.append(fileRow(f)));
    if (!files.length) frag.append(hint('tag', t('Нет файлов со всеми выбранными тегами.')));
  } else if (section === 'files') {
    const head = h('div', { class: 'sec-head' }, h('span', null, t('Файлы')),
      Library.data.files.length || Library.data.folders.length
        ? h('button', { class: 'plain link', title: t('Убрать из боковой панели все файлы и папки'), onclick: () => App.clearLibrary() }, t('Очистить'))
        : h('span'));
    frag.append(head);
    if (SidebarUI.isNaming) frag.append(nameField());
    // A folder stays when its name matches (then all its files show) or when some file inside matches.
    const folders = SidebarUI.query
      ? Library.folders.filter((f) => Searcher.nameMatches(f.name, SidebarUI.query) || filtered(Library.filesIn(f.id)).length)
      : Library.folders;
    folders.forEach((f) => frag.append(folderRow(f)));
    filtered(Library.filesIn(null)).forEach((f) => frag.append(fileRow(f)));
    if (!Library.folders.length && !Library.filesIn(null).length && !SidebarUI.isNaming) {
      frag.append(hint('docPlus', t('Откройте файл (⌘O) или перетащите его в окно.')));
    }
  } else if (section === 'recent') {
    const items = Library.recents.filter((e) => Searcher.nameMatches(e.name, SidebarUI.query));
    if (items.length) {
      frag.append(h('div', { class: 'sec-head' }, h('span', null, t('Недавно открытые')),
        h('button', { class: 'plain link', onclick: () => Library.clearRecents() }, t('Очистить'))));
      items.forEach((e) => frag.append(historyRow(e)));
    }
    if (!Library.recents.length) frag.append(hint('clock', t('Здесь появятся файлы, которые вы открывали.')));
  } else {
    const items = filtered(Library.favorites);
    if (items.length) {
      frag.append(h('div', { class: 'sec-head' }, h('span', null, t('Избранное'))));
      items.forEach((f) => frag.append(fileRow(f)));
    }
    if (!Library.favorites.length) frag.append(hint('star', t('Добавьте файл в избранное через контекстное меню.')));
  }

  list.replaceChildren(frag);
  list.scrollTop = scroll;
  if (SidebarUI.focusName) {
    SidebarUI.focusName = false;
    const input = list.querySelector('input.inline-name');
    if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
  }
}

const hint = (iconName, text) => h('div', { class: 'hint' }, icon(iconName, 26), h('div', null, text));

function nameField() {
  return h('div', { class: 'name-field' },
    h('div', { class: 'name-row' }, icon('folder', 15),
      h('input', {
        class: 'inline-name', type: 'text', value: SidebarUI.newName, placeholder: t('Название папки'), spellcheck: false,
        oninput: (e) => { SidebarUI.newName = e.target.value; },
        onkeydown: (e) => {
          if (e.key === 'Enter') commitNew();
          else if (e.key === 'Escape') { SidebarUI.newName = ''; cancelNaming(); App.render(['sidebar']); }
        },
        onblur: () => { if (SidebarUI.isNaming && !SidebarUI.nameError) commitNew(); },
      })),
    SidebarUI.nameError ? h('div', { class: 'name-error' }, SidebarUI.nameError) : null);
}

function beginNaming() {
  SidebarUI.newName = '';
  SidebarUI.nameError = null;
  SidebarUI.isNaming = true;
  SidebarUI.focusName = true;
  App.ui.sidebarSection = 'files';
  App.render(['sidebar']);
}

function cancelNaming() {
  SidebarUI.isNaming = false;
  SidebarUI.newName = '';
  SidebarUI.nameError = null;
  SidebarUI.pendingMove = null;
}

function commitNew() {
  if (!SidebarUI.isNaming) return;
  const name = SidebarUI.newName.trim();
  if (!name) { cancelNaming(); App.render(['sidebar']); return; }
  if (Library.folderExists(name)) {
    SidebarUI.nameError = t('Папка с таким именем уже есть.');
    SidebarUI.focusName = true;
    App.render(['sidebar']);
    return;
  }
  const folder = Library.createFolder(name);
  if (SidebarUI.pendingMove) Library.move(SidebarUI.pendingMove, folder.id);
  cancelNaming();
  App.render(['sidebar']);
}

function commitRename(folder) {
  const name = SidebarUI.renameText.trim();
  if (name && name !== folder.name && !Library.folderExists(name)) Library.renameFolder(folder.id, name);
  SidebarUI.renamingID = null;
  App.render(['sidebar']);
}

function dropFile(fileID, folderID) {
  if (Library.file(fileID)) Library.move(fileID, folderID);
}

function folderRow(folder) {
  const all = Library.filesIn(folder.id);
  const files = SidebarUI.query && Searcher.nameMatches(folder.name, SidebarUI.query) ? all : filtered(all);
  const wrap = h('div', { class: 'folder' });
  const expanded = folder.isExpanded;

  let head;
  if (SidebarUI.renamingID === folder.id) {
    head = h('div', { class: 'folder-head' }, icon(expanded ? 'down' : 'right', 12), icon('folder', 15),
      h('input', {
        class: 'inline-name', type: 'text', value: SidebarUI.renameText, spellcheck: false,
        oninput: (e) => { SidebarUI.renameText = e.target.value; },
        onkeydown: (e) => {
          if (e.key === 'Enter') commitRename(folder);
          else if (e.key === 'Escape') { SidebarUI.renamingID = null; App.render(['sidebar']); }
        },
        onblur: () => { if (SidebarUI.renamingID === folder.id) commitRename(folder); },
      }));
    SidebarUI.focusName = true;
  } else {
    const isSmart = !!folder.smart;
    head = h('div', {
      class: 'folder-head' + (SidebarUI.targetedFolder === folder.id ? ' targeted' : ''),
      onclick: () => Library.setExpanded(folder.id, !folder.isExpanded),
      oncontextmenu: (e) => Menus.at(e, [
        ...(isSmart ? [{ label: t('Изменить правила…'), action: () => openSmartFolderDialog(folder) }] : []),
        { label: t('Переименовать'), action: () => { SidebarUI.renameText = folder.name; SidebarUI.renamingID = folder.id; App.render(['sidebar']); } },
        ...(folder.sourcePath ? [
          { label: t('Показать в проводнике'), action: () => window.api.reveal(folder.sourcePath) },
          { label: t('Обновить из папки'), action: () => App.importFolder(folder.sourcePath, folder.id) },
        ] : []),
        { label: t('Удалить папку'), danger: true, action: () => Library.deleteFolder(folder.id) },
      ]),
      ondragover: (e) => {
        if (isSmart || !e.dataTransfer.types.includes('application/x-grizzly-file')) return;
        e.preventDefault();
        e.currentTarget.classList.add('targeted');
      },
      ondragleave: (e) => e.currentTarget.classList.remove('targeted'),
      ondrop: (e) => {
        if (isSmart) return;
        const id = e.dataTransfer.getData('application/x-grizzly-file');
        if (!id) return;
        e.preventDefault();
        e.stopPropagation();
        dropFile(id, folder.id);
      },
    }, icon(expanded ? 'down' : 'right', 12), icon(isSmart ? 'gear' : 'folder', 15),
    h('span', { class: 'grow ellipsis' }, folder.name), h('span', { class: 'count' }, files.length));
  }
  wrap.append(head);
  if (expanded) {
    const body = h('div', { class: 'folder-body' }, files.map((f) => fileRow(f)));
    if (!files.length && !SidebarUI.query) {
      body.append(h('div', { class: 'muted small pad' }, folder.smart ? t('Нет подходящих файлов.') : t('Пусто. Перетащите сюда файл.')));
    }
    wrap.append(body);
  }
  return wrap;
}

function fileRow(file, showsDate = false) {
  const missing = Library.isMissing(file.id);
  return h('div', {
    class: 'file' + (App.selectedFileID === file.id ? ' selected' : '') + (missing ? ' missing' : ''),
    draggable: true,
    title: file.path,
    ondragstart: (e) => {
      e.dataTransfer.setData('application/x-grizzly-file', file.id);
      e.dataTransfer.effectAllowed = 'move';
    },
    onclick: (e) => {
      App.selectedFileID = file.id;
      App.openLibraryFile(file.id, e.altKey);
      document.querySelectorAll('.file.selected').forEach((n) => n.classList.remove('selected'));
      e.currentTarget.classList.add('selected');
    },
    oncontextmenu: (e) => Menus.at(e, fileMenu(file)),
  },
  missing ? icon('warning', 15) : typeIcon(fileTypeOf(file.path), 15),
  h('span', { class: 'grow ellipsis' }, file.name),
  showsDate && file.lastOpened ? h('span', { class: 'small muted' }, relativeTime(file.lastOpened)) : null,
  file.isFavorite ? h('span', { class: 'fav' }, icon('star', 12, true)) : null);
}

function historyRow(entry) {
  const known = Library.fileByPath(entry.path);
  const missing = !!known && Library.isMissing(known.id);
  return h('div', {
    class: 'file' + (missing ? ' missing' : ''),
    title: entry.path,
    onclick: (e) => App.openHistory(entry, e.altKey),
    oncontextmenu: (e) => Menus.at(e, [
      { label: t('Открыть'), action: () => App.openHistory(entry) },
      { label: t('Открыть справа'), action: () => App.openHistory(entry, true) },
      { label: t('Показать в проводнике'), action: () => window.api.reveal(entry.path) },
      { separator: true },
      { label: t('Убрать из истории'), danger: true, action: () => Library.removeFromHistory(entry.path) },
    ]),
  },
  missing ? icon('warning', 15) : typeIcon(fileTypeOf(entry.path), 15),
  h('span', { class: 'grow ellipsis' }, entry.name),
  h('span', { class: 'small muted' }, relativeTime(entry.date)));
}

function fileMenu(file) {
  return [
    { label: t('Открыть'), action: () => App.openLibraryFile(file.id) },
    { label: t('Открыть справа'), action: () => App.openLibraryFile(file.id, true) },
    { label: t('Быстрый просмотр'), action: () => quickLook(file.id) },
    { label: file.isFavorite ? t('Убрать из избранного') : t('Добавить в избранное'), action: () => { Library.toggleFavorite(file.id); notify(file.isFavorite ? t('Добавлено в избранное.') : t('Убрано из избранного.'), 'star'); } },
    {
      label: t('Теги'),
      submenu: [
        ...Library.allTags.map((tag) => ({ label: (Library.hasTag(file.id, tag) ? '✓ ' : '    ') + '#' + tag, action: () => { notify(Library.hasTag(file.id, tag) ? t('Тег #%@ убран.', tag) : t('Тег #%@ добавлен.', tag), 'tag'); Library.toggleTag(file.id, tag); } })),
        ...(Library.allTags.length ? [{ separator: true }] : []),
        { label: t('Новый тег…'), action: () => newTag(file.id) },
      ],
    },
    {
      label: t('Переместить в…'),
      submenu: [
        ...Library.folders.map((f) => ({ label: f.name, disabled: file.folderID === f.id, action: () => Library.move(file.id, f.id) })),
        ...(file.folderID ? [{ separator: true }, { label: t('Вне папки'), action: () => Library.move(file.id, null) }] : []),
        { separator: true },
        { label: t('Новая папка…'), action: () => { SidebarUI.pendingMove = file.id; beginNaming(); } },
      ],
    },
    { separator: true },
    { label: t('Показать в проводнике'), action: () => window.api.reveal(file.path) },
    { label: t('Убрать из библиотеки'), danger: true, action: () => App.removeFromLibrary(file.id) },
  ];
}

function applySidebarVisibility() {
  document.body.classList.toggle('no-sidebar', !App.ui.sidebarVisible);
}

function initResizer() {
  const saved = Number(localStorage.getItem('grizzly.sidebarW') || localStorage.getItem('mdreader.sidebarW'));
  setSidebarWidth(saved >= 190 && saved <= 420 ? saved : 240);
  const bar = $('resizer');
  bar.addEventListener('pointerdown', (e) => {
    bar.setPointerCapture(e.pointerId);
    const move = (ev) => setSidebarWidth(Math.min(420, Math.max(190, ev.clientX)));
    const up = () => {
      bar.removeEventListener('pointermove', move);
      bar.removeEventListener('pointerup', up);
      try { localStorage.setItem('grizzly.sidebarW', String(parseInt(getComputedStyle(document.documentElement).getPropertyValue('--sidebar-w'), 10))); } catch { /* ignore */ }
    };
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', up);
  });
}

function setSidebarWidth(px) { document.documentElement.style.setProperty('--sidebar-w', px + 'px'); }


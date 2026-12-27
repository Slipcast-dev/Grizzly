const { app, BrowserWindow, Menu, dialog, ipcMain, shell, nativeTheme, screen } = require('electron');
const { spawn, execFile } = require('child_process');
const { once } = require('events');
const { Worker } = require('worker_threads');
const { randomUUID } = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const updater = require('./updater');
const fileio = require('./fileio');

const EXTENSIONS = ['md', 'markdown', 'mdown', 'txt', 'text', 'json', 'yaml', 'yml', 'csv', 'tsv', 'log',
  'xml', 'html', 'htm', 'ini', 'conf', 'toml', 'tex', 'rtf',
  'py', 'pyw', 'swift', 'c', 'h', 'cpp', 'cc', 'cxx', 'hpp', 'hh', 'hxx', 'cs', 'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'css', 'scss', 'php',
  'go', 'rs', 'java', 'kt', 'kts', 'sql', 'sh', 'bash', 'zsh', 'rb'];

// Portable build: keep settings and the library next to the .exe when that folder is writable.
// The app used to be called MD Reader: its data folders are renamed once so settings and the library carry over.
function migrate(from, to) {
  try { if (fs.existsSync(from) && !fs.existsSync(to)) fs.renameSync(from, to); } catch { /* start fresh */ }
}

(function pickDataDir() {
  const dir = process.env.PORTABLE_EXECUTABLE_DIR;
  if (!dir) {
    migrate(path.join(app.getPath('appData'), 'MD Reader'), path.join(app.getPath('appData'), 'Grizzly'));
    return;
  }
  migrate(path.join(dir, 'MDReaderData'), path.join(dir, 'GrizzlyData'));
  const data = path.join(dir, 'GrizzlyData');
  try {
    fs.mkdirSync(data, { recursive: true });
    fs.accessSync(data, fs.constants.W_OK);
    app.setPath('userData', data);
  } catch { /* read-only location: fall back to %APPDATA% */ }
})();

let STRINGS_EN = {};
try { STRINGS_EN = require('./strings-en.json'); } catch { /* English table is optional */ }

// Interface language: 'auto' follows the system (Russian on a Russian system, English otherwise), or 'ru' / 'en'.
const languagePath = () => path.join(app.getPath('userData'), 'language.json');
function loadLanguage() {
  try {
    const v = JSON.parse(fs.readFileSync(languagePath(), 'utf8')).language;
    return ['auto', 'ru', 'en'].includes(v) ? v : 'auto';
  } catch { return 'auto'; }
}
let languagePref = 'auto';
const resolveLocale = () => (languagePref === 'auto' ? (app.getLocale().toLowerCase().startsWith('ru') ? 'ru' : 'en') : languagePref);
const T = (key) => (resolveLocale() === 'ru' ? key : (STRINGS_EN[key] || key));

let win = null;
let forceClose = false;
let rendererReady = false;
let pendingFiles = [];

function filesFromArgv(argv) {
  const args = process.defaultApp ? argv.slice(2) : argv.slice(1);
  return args
    .filter((a) => !a.startsWith('-'))
    .map((a) => path.resolve(a))
    .filter((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } });
}


function deliver(paths) {
  if (!paths.length) return;
  approve(paths);
  if (win && rendererReady) win.webContents.send('open-files', paths);
  else pendingFiles.push(...paths);
}

const statePath = () => path.join(app.getPath('userData'), 'window.json');

function loadBounds() {
  try { return JSON.parse(fs.readFileSync(statePath(), 'utf8')); } catch { return {}; }
}

/** Drops a saved position that is no longer on any screen (a disconnected monitor would leave the window unreachable). */
function visibleOnScreen(b) {
  if (typeof b.x !== 'number' || typeof b.y !== 'number') return false;
  const w = b.width || 1100;
  const h = b.height || 720;
  return screen.getAllDisplays().some(({ workArea: a }) =>
    b.x + w > a.x + 80 && b.x < a.x + a.width - 80 && b.y + 40 > a.y && b.y < a.y + a.height - 40);
}

function createWindow() {
  const saved = loadBounds();
  if (!visibleOnScreen(saved)) { delete saved.x; delete saved.y; }
  win = new BrowserWindow({
    width: saved.width || 1100,
    height: saved.height || 720,
    x: saved.x,
    y: saved.y,
    minWidth: 720,
    minHeight: 460,
    show: false,
    title: 'Grizzly',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1e1f22' : '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  setupSpellcheck();
  // The page needs no camera, location, notifications and the like.
  win.webContents.session.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  win.webContents.session.setPermissionCheckHandler(() => false);
  if (app.isPackaged) win.webContents.on('devtools-opened', () => win.webContents.closeDevTools());
  if (saved.maximized) win.maximize();
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  win.webContents.setWindowOpenHandler(({ url }) => { openExternal(url); return { action: 'deny' }; });
  // The window never leaves its own page: a stray file:// link or drop must not replace the UI (the trusted-sender check would then fail).
  const ownPage = require('url').pathToFileURL(path.join(__dirname, 'renderer', 'index.html')).href;
  win.webContents.on('will-navigate', (e, url) => {
    if (url === ownPage) return;
    e.preventDefault();
    if (!url.startsWith('file://')) openExternal(url);
  });

  const saveBounds = () => {
    if (!win || win.isDestroyed()) return;
    const maximized = win.isMaximized();
    const b = win.getNormalBounds();
    try { fs.writeFileSync(statePath(), JSON.stringify({ ...b, maximized })); } catch { /* ignore */ }
  };
  win.on('close', (e) => {
    if (hasUnsaved && !forceClose) {
      // The page asks about every unsaved file (save / don't save / cancel) and then calls app:closeWindow.
      e.preventDefault();
      win.webContents.send('menu', 'closeWindow');
      return;
    }
    saveBounds();
  });
  win.on('closed', () => { cancelLibrarySearch(); stopAllWatchers(); win = null; rendererReady = false; });
}

/** Russian and English spelling check in text fields, with suggestions in the context menu. */
function setupSpellcheck() {
  const ses = win.webContents.session;
  try {
    const wanted = ['ru', 'en-US'].filter((l) => ses.availableSpellCheckerLanguages.includes(l));
    if (wanted.length) ses.setSpellCheckerLanguages(wanted);
  } catch { /* the system spell checker decides */ }
  win.webContents.on('context-menu', (_e, params) => {
    if (!params.isEditable && !params.selectionText) return;
    const items = [];
    if (params.misspelledWord) {
      for (const word of params.dictionarySuggestions.slice(0, 5)) {
        items.push({ label: word, click: () => win.webContents.replaceMisspelling(word) });
      }
      if (!params.dictionarySuggestions.length) items.push({ label: T('Нет вариантов'), enabled: false });
      items.push({ label: T('Добавить в словарь'), click: () => ses.addWordToSpellCheckerDictionary(params.misspelledWord) },
        { type: 'separator' });
    }
    if (params.isEditable) items.push({ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' });
    items.push({ role: 'copy' });
    if (params.isEditable) items.push({ role: 'paste' });
    items.push({ role: 'selectAll' });
    Menu.buildFromTemplate(items).popup({ window: win });
  });
}

function openExternal(url) {
  if (/^(https?:|mailto:)/i.test(url)) shell.openExternal(url);
}

function send(action) {
  if (win) win.webContents.send('menu', action);
}

function buildMenu() {
  const item = (label, action, accelerator, extra = {}) => ({
    label: T(label), accelerator, click: () => send(action), ...extra,
  });
  // Hidden twins give a second shortcut for the same command.
  const alias = (action, accelerator) => ({ label: action, accelerator, visible: false, click: () => send(action) });

  const template = [
    {
      label: T('Файл'),
      submenu: [
        item('Новый файл…', 'newFile', 'CmdOrCtrl+N'),
        item('Ежедневная заметка…', 'dailyNote'),
        item('Новый файл из шаблона…', 'fromTemplate'),
        item('Открыть…', 'open', 'CmdOrCtrl+O'),
        item('Добавить папку с диска…', 'openFolder', 'CmdOrCtrl+Shift+O'),
        item('Сохранить', 'save', 'CmdOrCtrl+S'),
        item('Сохранить как…', 'saveAs', 'CmdOrCtrl+Shift+S'),
        item('Закрыть вкладку', 'closeTab', 'CmdOrCtrl+W'),
        { type: 'separator' },
        item('Экспорт в HTML…', 'exportHtml'),
        item('Экспорт в PDF…', 'exportPdf'),
        item('Печать…', 'print', 'CmdOrCtrl+P'),
        { type: 'separator' },
        item('Палитра команд…', 'palette', 'CmdOrCtrl+Shift+P'),
        item('Настройки…', 'settings', 'CmdOrCtrl+,'),
        { type: 'separator' },
        { label: T('Выход'), role: 'quit' },
      ],
    },
    {
      label: T('Правка'),
      submenu: [
        { role: 'undo' }, { role: 'redo' }, { type: 'separator' },
        { role: 'cut' }, { role: 'copy' }, item('Копировать как HTML', 'copyHtml'), { role: 'paste' }, { role: 'selectAll' },
      ],
    },
    {
      label: T('Поиск'),
      submenu: [
        item('Найти…', 'find', 'CmdOrCtrl+F'),
        item('Найти и заменить…', 'replace', 'CmdOrCtrl+H'),
        item('Найти во всех файлах…', 'searchLibrary', 'CmdOrCtrl+Shift+F'),
        item('Перейти к строке…', 'goToLine', 'CmdOrCtrl+L'),
        { type: 'separator' },
        item('Найти далее', 'findNext', 'CmdOrCtrl+G'),
        item('Найти ранее', 'findPrev', 'CmdOrCtrl+Shift+G'),
        alias('findNext', 'F3'),
        alias('findPrev', 'Shift+F3'),
      ],
    },
    {
      label: T('Вкладки'),
      submenu: [
        item('Следующая вкладка', 'nextTab', 'CmdOrCtrl+Shift+]'),
        item('Предыдущая вкладка', 'prevTab', 'CmdOrCtrl+Shift+['),
        alias('nextTab', 'Ctrl+Tab'),
        alias('prevTab', 'Ctrl+Shift+Tab'),
        { type: 'separator' },
        item('Два файла рядом', 'split', 'CmdOrCtrl+\\'),
        item('Синхронная прокрутка', 'toggleSyncScroll'),
        item('Сравнить с другим файлом…', 'compareFiles'),
      ],
    },
    {
      label: T('Вид'),
      submenu: [
        item('Режим чтения', 'modeReading', 'CmdOrCtrl+Alt+1'),
        item('Исходник', 'modeSource', 'CmdOrCtrl+Alt+2'),
        item('Правка', 'modeEdit', 'CmdOrCtrl+Alt+3'),
        { type: 'separator' },
        item('Режим фокуса', 'toggleFocus'),
        item('Печатная машинка', 'toggleTypewriter'),
        { type: 'separator' },
        item('Обновить файл', 'reload', 'CmdOrCtrl+R'),
        item('Крупнее', 'fontUp', 'CmdOrCtrl+Plus'),
        item('Мельче', 'fontDown', 'CmdOrCtrl+-'),
        alias('fontUp', 'CmdOrCtrl+='),
        { type: 'separator' },
        { role: 'togglefullscreen' },
        ...(app.isPackaged ? [] : [{ label: 'DevTools', accelerator: 'CmdOrCtrl+Shift+I', visible: false, role: 'toggleDevTools' }]),
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ---- IPC ----------------------------------------------------------------

const { rtfToText } = fileio;
const readTextAsync = (file, limit = MAX_READ, formatPath = file) => fileio.readTextAsync(file, limit, formatPath);

/** IPC hardening: only the app's own main window frame may call, and only with absolute paths to supported file types. */
const INDEX_URL = pathToFileURL(path.join(__dirname, 'renderer', 'index.html')).href;
function trusted(e) {
  try {
    return !!win && !win.isDestroyed()
      && e.sender === win.webContents
      && e.senderFrame === win.webContents.mainFrame
      && e.senderFrame.url === INDEX_URL;
  } catch { return false; }
}
function validPath(file) {
  return typeof file === 'string' && path.isAbsolute(file) && !file.includes('\0')
    && EXTENSIONS.includes(path.extname(file).slice(1).toLowerCase());
}
const refuse = { ok: false, code: 'EACCES' };

// Права выдаются только нативным вводом и сохраняются независимо от изменяемых renderer метаданных.
const approvedRead = new Map();
const approvedWrite = new Map();
const approvedDirs = new Map();
const accessPath = () => path.join(app.getPath('userData'), 'file-access.json');
const absolutePath = (file) => typeof file === 'string' && path.isAbsolute(file) && !file.includes('\0');

function inside(parent, target) {
  const rel = path.relative(parent, target);
  return rel === '' || (!path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep));
}

/** Путь отсутствующего файла можно сохранить, если его ближайший родитель всё ещё указывает туда же. */
function canonicalPath(file) {
  if (!absolutePath(file)) return null;
  const missing = [];
  let current = path.resolve(file);
  for (;;) {
    try { return path.join(fs.realpathSync.native(current), ...missing.reverse()); } catch (err) {
      if (err.code !== 'ENOENT') return null;
      // realpath также возвращает ENOENT для висячего симлинка. Такой путь не выдаёт разрешение.
      try { fs.lstatSync(current); return null; } catch (statError) {
        if (statError.code !== 'ENOENT') return null;
      }
      const parent = path.dirname(current);
      if (current === parent) return null;
      missing.push(path.basename(current));
      current = parent;
    }
  }
}

function isAppStatePath(target) {
  const root = canonicalPath(app.getPath('userData'));
  return !!root && inside(root, target);
}

function loadAccess() {
  try {
    const stored = JSON.parse(fs.readFileSync(accessPath(), 'utf8'));
    for (const [key, dest] of [['read', approvedRead], ['write', approvedWrite], ['dirs', approvedDirs]]) {
      if (!Array.isArray(stored[key])) continue;
      for (const entry of stored[key]) {
        if (!Array.isArray(entry) || !absolutePath(entry[0]) || !absolutePath(entry[1])) continue;
        dest.set(path.resolve(entry[0]), path.resolve(entry[1]));
      }
    }
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn('Grizzly could not restore file permissions:', err.code || err.name);
  }
}

function saveAccess() {
  const file = accessPath();
  const temp = path.join(path.dirname(file), `.grizzly-access-${randomUUID()}.tmp`);
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(temp, JSON.stringify({ read: [...approvedRead], write: [...approvedWrite], dirs: [...approvedDirs] }),
      { flag: 'wx', mode: 0o600 });
    fs.renameSync(temp, file);
  } catch (err) { console.warn('Grizzly could not save file permissions:', err.code || err.name); }
  finally {
    try { fs.rmSync(temp, { force: true }); } catch (err) { console.warn('Grizzly could not clean file permissions:', err.code || err.name); }
  }
}

function grant(list, map, directories = false) {
  let changed = false;
  for (const file of list) {
    if (directories ? !absolutePath(file) : !validPath(file)) continue;
    const target = canonicalPath(file);
    if (!target || isAppStatePath(target)) continue;
    const source = path.resolve(file);
    if (map.has(source) && path.relative(map.get(source), target) === '') continue;
    map.set(source, target);
    changed = true;
  }
  return changed;
}

const approveRead = (list) => { if (grant(list, approvedRead)) saveAccess(); };
const approve = (list) => {
  const readChanged = grant(list, approvedRead);
  const writeChanged = grant(list, approvedWrite);
  if (readChanged || writeChanged) saveAccess();
};
const approveDir = (list) => { if (grant(list, approvedDirs, true)) saveAccess(); };

function inApprovedDirectory(source, target) {
  for (const [requested, approved] of approvedDirs) {
    if (inside(requested, source) && inside(approved, target)) return true;
  }
  return false;
}

function authorizedPath(file, map) {
  if (!absolutePath(file)) return null;
  const source = path.resolve(file);
  const target = canonicalPath(source);
  if (!target || isAppStatePath(target)) return null;
  const approved = map.get(source);
  return ((approved && path.relative(approved, target) === '') || inApprovedDirectory(source, target)) ? target : null;
}

function isUnderApprovedDir(file) { return authorizedPath(file, new Map()) !== null; }
function canRead(file) { return authorizedPath(file, approvedRead) !== null; }
function canWrite(file) { return authorizedPath(file, approvedWrite) !== null; }
const MAX_READ = 200 * 1024 * 1024;

ipcMain.handle('app:info', (e) => trusted(e) ? ({
  platform: process.platform,
  locale: resolveLocale(),
  language: languagePref,
  version: app.getVersion(),
  codename: require('./package.json').codename || '',
}) : null);

ipcMain.handle('language:set', (e, language) => {
  if (!trusted(e) || !['auto', 'ru', 'en'].includes(language)) return resolveLocale();
  languagePref = language;
  try { fs.writeFileSync(languagePath(), JSON.stringify({ language })); } catch { /* not persisted this time */ }
  buildMenu();
  return resolveLocale();
});

ipcMain.on('renderer:ready', (e) => {
  if (!win || !trusted(e)) return;
  rendererReady = true;
  if (pendingFiles.length) { win.webContents.send('open-files', pendingFiles); pendingFiles = []; }
});

ipcMain.handle('dialog:open', async (e) => {
  if (!trusted(e)) return [];
  const result = await dialog.showOpenDialog(win, {
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: T('Файлы Grizzly'), extensions: EXTENSIONS },
      { name: T('Все файлы'), extensions: ['*'] },
    ],
  });
  if (!result.canceled) approve(result.filePaths);
  return result.canceled ? [] : result.filePaths;
});

ipcMain.handle('dialog:openFolder', async (e) => {
  if (!trusted(e)) return [];
  const result = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'multiSelections'] });
  if (!result.canceled) approveDir(result.filePaths);
  return result.canceled ? [] : result.filePaths;
});

/** Preload-only approval for genuine OS-dropped files/folders (webUtils.getPathForFile returns "" for forged File objects). */
ipcMain.on('file:approveDrop', (e, target) => {
  e.returnValue = false;
  if (!trusted(e) || typeof target !== 'string' || !path.isAbsolute(target) || target.includes('\0')) return;
  try {
    const st = fs.statSync(target);
    if (st.isDirectory()) { approveDir([target]); e.returnValue = isUnderApprovedDir(target); }
    else if (st.isFile() && validPath(target)) { approve([target]); e.returnValue = canRead(target); }
  } catch { /* ignore */ }
});

/** Supported files under an approved directory (subfolders included), grouped by their directory. Null if not allowed or not a directory. */
ipcMain.handle('fs:scanDir', async (e, root) => {
  if (!trusted(e) || typeof root !== 'string' || !path.isAbsolute(root) || !isUnderApprovedDir(root)) return null;
  const rootTarget = authorizedPath(root, new Map());
  if (!rootTarget) return null;
  try { if (!(await fs.promises.stat(rootTarget)).isDirectory()) return null; } catch { return null; }
  const out = [];
  const walk = async (dir, depth) => {
    let entries;
    const target = authorizedPath(dir, new Map());
    if (!target) return;
    try { entries = await fs.promises.readdir(target, { withFileTypes: true }); } catch { return; }
    for (const ent of entries) {
      if (ent.name.startsWith('.')) continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) { if (depth < 8) await walk(full, depth + 1); }
      else if (ent.isFile() && validPath(full) && canRead(full)) out.push({ path: full, dir });
    }
  };
  await walk(root, 0);
  return out;
});

ipcMain.handle('file:read', async (e, file) => {
  if (!trusted(e) || !validPath(file)) return refuse;
  const target = authorizedPath(file, approvedRead);
  if (!target) return refuse;
  try {
    const { text, encoding, mtimeMs } = await readTextAsync(target, MAX_READ, file);
    return { ok: true, text, encoding, mtimeMs };
  } catch (err) {
    return { ok: false, code: err.code || 'EREAD' };
  }
});

/** Plain text as a minimal RTF document (the original formatting is not kept). */
function textToRtf(text) {
  let out = '{\\rtf1\\ansi\\ansicpg1252\\deff0{\\fonttbl{\\f0\\fswiss Helvetica;}}\\f0\\fs24 ';
  for (const ch of text) {
    if (ch === '\\' || ch === '{' || ch === '}') out += '\\' + ch;
    else if (ch === '\n') out += '\\par\n';
    else if (ch === '\t') out += '\\tab ';
    else if (ch === '\r') continue;
    else if (ch.codePointAt(0) < 128) out += ch;
    else for (let i = 0; i < ch.length; i++) { const u = ch.charCodeAt(i); out += '\\u' + (u > 32767 ? u - 65536 : u) + '?'; }
  }
  return out + '}';
}

const UTF8_BOM = Buffer.from([0xef, 0xbb, 0xbf]);

/** Читает только BOM. Асинхронный путь записи не выполняет файловый I/O в главном потоке. */
async function encodeTextAsync(text, encoding, file) {
  if (encoding !== 'UTF-8') return encodeText(text, encoding);
  let bom = false;
  try {
    const head = Buffer.alloc(3);
    const handle = await fs.promises.open(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0));
    try { bom = (await handle.read(head, 0, 3, 0)).bytesRead === 3 && head.equals(UTF8_BOM); }
    finally { await handle.close(); }
  } catch (err) { if (err.code !== 'ENOENT') throw err; }
  return bom ? Buffer.concat([UTF8_BOM, Buffer.from(text, 'utf8')]) : Buffer.from(text, 'utf8');
}

function encodeText(text, encoding) {
  switch (encoding) {
    case 'UTF-16': return Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')]);
    case 'Windows-1251': case 'KOI8-R': case 'CP866': return fileio.encode8(text, encoding);
    case 'ISO-8859-1': return fileio.encodeLatin1(text);
    case 'RTF': return Buffer.from(textToRtf(text), 'latin1');
    default: throw Object.assign(new Error('unsupported encoding'), { code: 'EENCODE' });
  }
}

ipcMain.handle('file:write', async (e, file, text, encoding, expectedMtimeMs) => {
  if (!trusted(e) || !validPath(file) || typeof text !== 'string' || text.length > MAX_READ) return refuse;
  const target = authorizedPath(file, approvedWrite);
  if (!target) return refuse;
  try {
    const encoded = await encodeTextAsync(text, encoding, target);
    if (authorizedPath(file, approvedWrite) !== target) return refuse;
    await fileio.replaceFileIfUnchangedAsync(target, encoded, expectedMtimeMs, false);
    const st = await fs.promises.stat(target);
    return { ok: true, mtimeMs: st.mtimeMs };
  } catch (err) {
    return { ok: false, code: err.code || 'EWRITE', message: err.message };
  }
});

const FORMATS = [
  ['Markdown', ['md', 'markdown', 'mdown']], ['Text', ['txt', 'text']], ['JSON', ['json']], ['YAML', ['yaml', 'yml']],
  ['CSV', ['csv']], ['TSV', ['tsv']], ['Log', ['log']], ['XML', ['xml']], ['HTML', ['html', 'htm']],
  ['Config', ['ini', 'conf', 'toml']], ['TeX', ['tex']], ['RTF', ['rtf']],
  ['Python', ['py', 'pyw']], ['Swift', ['swift']], ['C / C++', ['cpp', 'c', 'cc', 'cxx', 'h', 'hpp', 'hh', 'hxx']], ['C#', ['cs']],
  ['JavaScript', ['js', 'mjs', 'cjs', 'jsx']], ['TypeScript', ['ts', 'tsx']], ['CSS', ['css', 'scss']], ['PHP', ['php']],
  ['Go', ['go']], ['Rust', ['rs']], ['Java', ['java']], ['Kotlin', ['kt', 'kts']], ['SQL', ['sql']], ['Shell', ['sh', 'bash', 'zsh']], ['Ruby', ['rb']],
];

/** Starter content for a newly created file. */
function templateFor(ext) {
  switch (ext) {
    case 'md': case 'markdown': case 'mdown': return '# \n\n';
    case 'json': return '{\n  \n}\n';
    case 'csv': return 'column1,column2\n';
    case 'tsv': return 'column1\tcolumn2\n';
    case 'html': case 'htm': return '<!DOCTYPE html>\n<html>\n<head>\n  <meta charset="utf-8">\n  <title></title>\n</head>\n<body>\n\n</body>\n</html>\n';
    case 'xml': return '<?xml version="1.0" encoding="UTF-8"?>\n';
    case 'tex': return '\\documentclass{article}\n\\begin{document}\n\n\\end{document}\n';
    case 'swift': return 'import Foundation\n\n';
    case 'c': return '#include <stdio.h>\n\nint main(void) {\n    return 0;\n}\n';
    case 'cpp': case 'cc': case 'cxx': return '#include <iostream>\n\nint main() {\n    return 0;\n}\n';
    case 'h': case 'hpp': case 'hh': case 'hxx': return '#pragma once\n';
    case 'cs': return 'using System;\n\nclass Program\n{\n    static void Main()\n    {\n    }\n}\n';
    case 'js': case 'mjs': case 'cjs': case 'jsx': return "'use strict';\n\n";
    case 'css': case 'scss': return 'body {\n}\n';
    case 'php': return '<?php\n\n';
    case 'go': return 'package main\n\nfunc main() {\n}\n';
    case 'rs': return 'fn main() {\n}\n';
    case 'java': return 'public class Main {\n}\n';
    case 'sh': case 'bash': case 'zsh': return '#!/bin/sh\n\n';
    case 'rb': return '# frozen_string_literal: true\n\n';
    default: return '';
  }
}

/** New file: the user picks name, place and format; the file is written with a starter template. */
ipcMain.handle('dialog:newFile', async (e, dir) => {
  if (!trusted(e)) return refuse;
  const result = await dialog.showSaveDialog(win, {
    title: T('Новый файл'),
    defaultPath: path.join(typeof dir === 'string' && path.isAbsolute(dir) ? dir : app.getPath('documents'), T('Без названия')),
    filters: FORMATS.map(([label, exts]) => ({ name: `${label} (.${exts[0]})`, extensions: exts })),
  });
  if (result.canceled || !result.filePath) return { ok: false, code: 'ECANCEL' };
  let file = result.filePath;
  if (!EXTENSIONS.includes(path.extname(file).slice(1).toLowerCase())) {
    file += '.md';
    // The dialog already confirmed the name without the extension; the real target may be an existing file.
    if (await fileio.pathExists(file)) return { ok: false, code: 'EEXIST', name: path.basename(file) };
  }
  const ext = path.extname(file).slice(1).toLowerCase();
  try {
    const target = canonicalPath(file);
    if (!target || isAppStatePath(target)) return refuse;
    const data = await encodeTextAsync(templateFor(ext), ext === 'rtf' ? 'RTF' : 'UTF-8', target);
    await fileio.replaceFileAsync(target, data, false);
    approve([file]);
    return { ok: true, path: file };
  } catch (err) {
    return { ok: false, code: err.code || 'EWRITE', name: path.basename(file) };
  }
});

/** Save a copy in a chosen format and place; the open document is left as it is. */
ipcMain.handle('dialog:saveAs', async (e, name, text, encoding, dir) => {
  if (!trusted(e) || typeof name !== 'string' || typeof text !== 'string' || text.length > MAX_READ) return refuse;
  const own = path.extname(name).slice(1).toLowerCase();
  // The format of the current file comes first, so it is the dialog's default.
  const formats = [...FORMATS].sort((a, b) => Number(b[1].includes(own)) - Number(a[1].includes(own)));
  const result = await dialog.showSaveDialog(win, {
    title: T('Сохранить как…'),
    // The name is offered without its extension: the format is chosen with the file-type list and added on save.
    defaultPath: path.join(typeof dir === 'string' && path.isAbsolute(dir) ? dir : app.getPath('documents'), path.basename(name, path.extname(name))),
    filters: formats.map(([label, exts]) => ({ name: `${label} (.${exts[0]})`, extensions: exts })),
  });
  if (result.canceled || !result.filePath) return { ok: false, code: 'ECANCEL' };
  let file = result.filePath;
  if (!EXTENSIONS.includes(path.extname(file).slice(1).toLowerCase())) {
    file += '.' + formats[0][1][0];
    if (await fileio.pathExists(file)) return { ok: false, code: 'EEXIST' };
  }
  const toRtf = path.extname(file).toLowerCase() === '.rtf';
  // Text formats keep the source encoding; RTF is its own container and RTF sources become UTF-8.
  let enc = toRtf ? 'RTF' : (encoding === 'RTF' ? 'UTF-8' : encoding);
  try {
    const target = canonicalPath(file);
    if (!target || isAppStatePath(target)) return refuse;
    let data;
    try { data = await encodeTextAsync(text, enc, target); } catch (err) {
      if (err.code !== 'EENCODE' || enc === 'UTF-8') throw err;
      enc = 'UTF-8';
      data = await encodeTextAsync(text, enc, target);
    }
    await fileio.replaceFileAsync(target, data, false);
    approve([file]);
    return { ok: true, path: file, encoding: enc };
  } catch (err) {
    return { ok: false, code: err.code || 'EWRITE' };
  }
});

ipcMain.handle('dialog:confirmSave', async (e, name) => {
  if (!trusted(e)) return 'cancel';
  const { response } = await dialog.showMessageBox(win, {
    type: 'warning',
    message: T('Сохранить изменения в «%@»?').replace('%@', name),
    detail: T('Изменения будут потеряны, если их не сохранить.'),
    buttons: [T('Сохранить'), T('Не сохранять'), T('Отмена')],
    defaultId: 0,
    cancelId: 2,
    noLink: true,
  });
  return ['save', 'discard', 'cancel'][response];
});

let hasUnsaved = false;
ipcMain.on('app:dirty', (e, dirty) => { if (trusted(e)) hasUnsaved = !!dirty; });

ipcMain.handle('file:mtimes', async (e, files) => {
  const out = Object.create(null);
  if (!trusted(e) || !Array.isArray(files)) return out;
  const queue = files.slice(0, 5000);
  for (let offset = 0; offset < queue.length; offset += 32) {
    await Promise.all(queue.slice(offset, offset + 32).map(async (file) => {
      if (typeof file !== 'string') return;
      const target = validPath(file) ? authorizedPath(file, approvedRead) : null;
      if (!target) { out[file] = null; return; }
      try { out[file] = (await fs.promises.stat(target)).mtimeMs; } catch { out[file] = null; }
    }));
  }
  return out;
});

const fileWatchers = new Map();

function stopWatcher(key) {
  const entry = fileWatchers.get(key);
  if (!entry) return;
  if (entry.timer) clearTimeout(entry.timer);
  entry.watcher.close();
  fileWatchers.delete(key);
}

function stopAllWatchers() {
  for (const key of fileWatchers.keys()) stopWatcher(key);
}

ipcMain.handle('file:watchSet', (e, files) => {
  if (!trusted(e) || !Array.isArray(files)) return false;
  const wanted = new Map();
  for (const file of files.slice(0, 5000)) {
    const target = validPath(file) ? authorizedPath(file, approvedRead) : null;
    if (target) wanted.set(path.resolve(file), target);
  }
  for (const key of fileWatchers.keys()) {
    if (wanted.get(key) !== fileWatchers.get(key).target) stopWatcher(key);
  }
  for (const [requested, target] of wanted) {
    if (fileWatchers.has(requested)) continue;
    try {
      const entry = { watcher: null, timer: null, target };
      entry.watcher = fs.watch(target, { persistent: false }, (event) => {
        if (entry.timer) clearTimeout(entry.timer);
        entry.timer = setTimeout(() => {
          entry.timer = null;
          if (event === 'rename') stopWatcher(requested);
          if (win && !win.isDestroyed()) win.webContents.send('file-changed', requested);
        }, 150);
      });
      entry.watcher.on('error', () => stopWatcher(requested));
      fileWatchers.set(requested, entry);
    } catch { /* Опрос файлов обработает временную недоступность. */ }
  }
  return true;
});

let librarySearch = null;
function cancelLibrarySearch() { if (librarySearch) librarySearch.finish([]); }

/** Запросы с регулярными выражениями выполняются в рабочем потоке с общим сроком и ограничениями памяти. */
ipcMain.handle('file:searchInFiles', (e, files, query, options) => {
  if (!trusted(e) || !Array.isArray(files) || typeof query !== 'string') return [];
  cancelLibrarySearch();
  if (!query.trim() || query.length > 4096) return [];
  const allowed = [];
  for (const file of new Set(files.slice(0, 5000))) {
    const target = validPath(file) ? authorizedPath(file, approvedRead) : null;
    if (target) allowed.push({ file, target });
  }
  if (!allowed.length) return [];

  return new Promise((resolve) => {
    let worker;
    try {
      worker = new Worker(path.join(__dirname, 'search-worker.js'), {
        workerData: { files: allowed, query, options: {
          caseSensitive: !!options?.caseSensitive, wholeWord: !!options?.wholeWord, regex: !!options?.regex,
        } },
        resourceLimits: { maxOldGenerationSizeMb: 96 },
      });
    } catch (err) {
      console.warn('Library search failed:', err.code || err.name);
      resolve([]);
      return;
    }
    const run = {
      finish(results) {
        if (librarySearch !== run) return;
        librarySearch = null;
        clearTimeout(timer);
        worker.terminate().catch((err) => console.warn('Library search shutdown failed:', err.code || err.name));
        resolve(results);
      },
    };
    const timer = setTimeout(() => run.finish([]), 8000);
    librarySearch = run;
    worker.once('message', (results) => run.finish(results));
    worker.once('error', (err) => { console.warn('Library search failed:', err.code || err.name); run.finish([]); });
    worker.once('exit', () => run.finish([]));
  });
});
ipcMain.handle('file:cancelSearchInFiles', (e) => { if (trusted(e)) cancelLibrarySearch(); });

function imageMime(buf) {
  if (buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  const head = buf.toString('ascii', 0, 12);
  if (head.startsWith('GIF87a') || head.startsWith('GIF89a')) return 'image/gif';
  if (head.startsWith('RIFF') && head.endsWith('WEBP')) return 'image/webp';
  if (head.endsWith('ftypavif') || head.endsWith('ftypavis')) return 'image/avif';
  return null;
}

ipcMain.handle('file:readMarkdownImage', async (e, file, relativeURL) => {
  if (!trusted(e) || !validPath(file) || !/\.(?:md|markdown|mdown)$/i.test(file)
      || typeof relativeURL !== 'string' || relativeURL.length > 4096) return null;
  const target = authorizedPath(file, approvedRead);
  if (!target) return null;
  let relative;
  try { relative = decodeURIComponent(relativeURL); } catch { return null; }
  if (!relative || /[:?#\u0000-\u001f\\]/.test(relative) || relative.startsWith('/')
      || relative.split('/').includes('..') || !/\.(?:png|jpe?g|gif|webp|avif)$/i.test(relative)) return null;
  const parent = path.dirname(target);
  const image = canonicalPath(path.join(parent, relative));
  if (!image || !inside(parent, image) || isAppStatePath(image)) return null;
  try {
    const { buf } = await fileio.readFileSnapshot(image, 5 * 1024 * 1024);
    const mime = imageMime(buf);
    return mime ? `data:${mime};base64,${buf.toString('base64')}` : null;
  } catch { return null; }
});

ipcMain.handle('shell:reveal', (e, file) => {
  if (!trusted(e) || !absolutePath(file)) return;
  if ((validPath(file) && canRead(file)) || isUnderApprovedDir(file)) shell.showItemInFolder(file);
});
ipcMain.handle('shell:external', (e, url) => { if (trusted(e)) openExternal(String(url)); });

ipcMain.handle('dialog:confirmUtf8', async (e, name, encoding) => {
  if (!trusted(e)) return false;
  const { response } = await dialog.showMessageBox(win, {
    type: 'warning',
    message: T('В тексте есть символы (например, эмодзи), которых нет в кодировке %@.').replace('%@', String(encoding)),
    detail: T('Сохранить файл «%@» в кодировке UTF-8?').replace('%@', String(name)),
    buttons: [T('Сохранить в UTF-8'), T('Отмена')],
    defaultId: 0,
    cancelId: 1,
    noLink: true,
  });
  return response === 0;
});

ipcMain.handle('app:emoji', (e) => { if (trusted(e)) app.showEmojiPanel(); });

/** Called by the page once every unsaved file was saved or its edits were dropped on purpose. */
ipcMain.handle('app:closeWindow', (e) => {
  if (!trusted(e) || !win) return;
  forceClose = true;
  win.close();
});

// ---- Обновления ------------------------------------------------------------

let pendingRelease = null;
let downloadedUpdate = null;
let downloading = false;
let applying = false;
const updateDirectory = () => path.join(app.getPath('userData'), 'Updates');

/** Удаляет только старые временные каталоги Grizzly в собственном хранилище. */
async function pruneUpdates() {
  try {
    const dir = updateDirectory();
    const entries = await fs.promises.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory() || !/^grizzly-update-[a-zA-Z0-9]+$/.test(entry.name)) continue;
      const target = path.join(dir, entry.name);
      const stat = await fs.promises.lstat(target);
      if (stat.isDirectory() && Date.now() - stat.mtimeMs > 7 * 24 * 60 * 60 * 1000) {
        await fs.promises.rm(target, { recursive: true, force: true });
      }
    }
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn('Grizzly could not clean old updates:', err.code || err.name);
  }
}

const windowsPowerShell = () => path.join(process.env.SystemRoot || 'C:\Windows',
  'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');

/** Authenticode проверяется и для исходного portable-файла, и для кандидата. */
async function matchingWindowsPublisher(file, target) {
  if (process.platform !== 'win32' || !absolutePath(target)) return false;
  const check = [
    '$ErrorActionPreference = "Stop"',
    '$current = Get-AuthenticodeSignature -LiteralPath $env:GRIZZLY_CURRENT',
    '$update = Get-AuthenticodeSignature -LiteralPath $env:GRIZZLY_UPDATE',
    'if ($current.Status -eq "Valid" -and $update.Status -eq "Valid" -and $current.SignerCertificate.Thumbprint -eq $update.SignerCertificate.Thumbprint) { exit 0 }',
    'exit 1',
  ].join('; ');
  return new Promise((resolve) => {
    execFile(windowsPowerShell(), ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', check], {
      env: { ...process.env, GRIZZLY_CURRENT: target, GRIZZLY_UPDATE: file },
      windowsHide: true, timeout: 20000,
    }, (err) => resolve(!err));
  });
}

ipcMain.handle('update:check', async (e) => {
  if (!trusted(e)) return { ok: false };
  const current = app.getVersion();
  try {
    const release = await updater.fetchLatest(current);
    if (release && updater.isNewer(release.version, current)) {
      pendingRelease = release;
      return { ok: true, available: true, current, version: release.version, notes: release.notes };
    }
    pendingRelease = null;
    return { ok: true, available: false, current };
  } catch {
    return { ok: false, current };
  }
});

ipcMain.handle('update:download', async (e) => {
  if (!trusted(e) || !pendingRelease || downloading || applying) return { ok: false };
  const release = pendingRelease;
  if (downloadedUpdate?.release === release) return { ok: true, manual: !downloadedUpdate.target };
  downloading = true;
  try {
    if (downloadedUpdate) await updater.removeDownload(downloadedUpdate.file);
    downloadedUpdate = null;
    const file = await updater.download(release, app.getVersion(), (progress) => {
      if (win && !win.isDestroyed()) win.webContents.send('update:progress', progress);
    }, updateDirectory());
    const portable = process.env.PORTABLE_EXECUTABLE_FILE;
    const target = await matchingWindowsPublisher(file, portable) ? portable : null;
    downloadedUpdate = { file, target, release };
    return { ok: true, manual: !target };
  } catch (err) {
    return { ok: false, code: err.code || 'EDOWNLOAD' };
  } finally { downloading = false; }
});

async function saveDownloadedUpdate(file) {
  const result = await dialog.showSaveDialog(win, {
    title: T('Сохранить как…'),
    defaultPath: path.join(app.getPath('downloads'), path.basename(file)),
  });
  if (result.canceled || !result.filePath) return { ok: false, code: 'ECANCEL' };
  const destination = canonicalPath(result.filePath);
  const current = canonicalPath(process.env.PORTABLE_EXECUTABLE_FILE);
  if (!destination || isAppStatePath(destination)
      || (current && path.relative(destination, current) === '')) return { ok: false, code: 'EWRITE' };
  const stage = path.join(path.dirname(destination), `.grizzly-${randomUUID()}.tmp`);
  try {
    await fs.promises.copyFile(file, stage, fs.constants.COPYFILE_EXCL);
    if (file.endsWith('.AppImage')) await fs.promises.chmod(stage, 0o700);
    await fs.promises.rename(stage, destination);
    shell.showItemInFolder(destination);
    await updater.removeDownload(file);
    downloadedUpdate = null;
    return { ok: false, code: 'MANUAL' };
  } catch {
    return { ok: false, code: 'EWRITE' };
  } finally { await fs.promises.rm(stage, { force: true }).catch(() => {}); }
}

ipcMain.handle('update:apply', async (e) => {
  if (!trusted(e) || !downloadedUpdate || applying || downloading) return { ok: false };
  const { file, target } = downloadedUpdate;
  applying = true;
  try {
    if (!target || !(await matchingWindowsPublisher(file, target))) return await saveDownloadedUpdate(file);
    const script = path.join(path.dirname(file), 'replace.ps1');
    await fs.promises.writeFile(script, updater.REPLACE_SCRIPT, { mode: 0o600 });
    const helper = spawn(windowsPowerShell(), ['-NoLogo', '-NoProfile', '-NonInteractive',
      '-ExecutionPolicy', 'RemoteSigned', '-File', script, '-Source', file, '-Target', target, '-AppPID', String(process.pid)],
    { detached: true, stdio: 'ignore', windowsHide: true });
    await once(helper, 'spawn');
    helper.unref();
    downloadedUpdate = null; // Временной папкой теперь владеет процесс установки.
    forceClose = true;
    setTimeout(() => app.quit(), 100);
    return { ok: true };
  } catch (err) {
    console.warn('Grizzly could not start an update:', err.code || err.name);
    return await saveDownloadedUpdate(file);
  } finally { applying = false; }
});

// Порядок IPC-запросов сохраняется и при асинхронной записи на диск.
let stateWrites = Promise.resolve();
function stateOperation(operation) {
  const result = stateWrites.then(operation);
  stateWrites = result.catch(() => {});
  return result;
}

const sessionPath = () => path.join(app.getPath('userData'), 'session.json');
const MAX_SESSION_BYTES = 1024 * 1024;

function sessionPaths(session) {
  for (const field of ['paths', 'files', 'open']) {
    if (Array.isArray(session[field])) return session[field];
  }
  return null;
}

ipcMain.handle('session:save', (e, session) => {
  if (!trusted(e) || !session || typeof session !== 'object') return false;
  const paths = sessionPaths(session);
  if (!paths || paths.length > 5000 || !paths.every((file) => validPath(file) && canRead(file))) return false;
  const snapshot = {
    paths,
    scroll: paths.map((_, i) => Number.isFinite(session.scroll?.[i]) ? Math.max(0, session.scroll[i]) : 0),
    left: Number.isInteger(session.left) ? session.left : -1,
    right: Number.isInteger(session.right) ? session.right : -1,
    split: session.split === true,
    focus: session.focus === 'right' ? 'right' : 'left',
    mode: ['reading', 'source', 'edit'].includes(session.mode) ? session.mode : 'reading',
    date: Date.now(),
  };
  const json = JSON.stringify(snapshot);
  if (Buffer.byteLength(json) > MAX_SESSION_BYTES) return false;
  return stateOperation(async () => {
    try { await fileio.writeAtomic(sessionPath(), json); return true; } catch { return false; }
  });
});

ipcMain.handle('session:take', (e) => {
  if (!trusted(e)) return null;
  return stateOperation(async () => {
    let buf;
    try { ({ buf } = await fileio.readFileSnapshot(sessionPath(), MAX_SESSION_BYTES)); } catch { return null; }
    try {
      await fs.promises.rm(sessionPath(), { force: true });
      const session = JSON.parse(buf.toString('utf8'));
      if (!Number.isFinite(session?.date) || Math.abs(Date.now() - session.date) >= 10 * 60 * 1000) return null;
      const paths = sessionPaths(session);
      if (!paths) return null;
      // Индексы панелей и прокрутки относятся к исходному списку. Недоступные элементы остаются пустыми.
      return { ...session, paths: paths.map((file) => validPath(file) && canRead(file) ? file : null) };
    } catch { return null; }
  });
});

// Черновики содержат текст для восстановления, но не выдают право открыть или перезаписать исходный путь.
const recovery = () => new fileio.RecoveryStore(path.join(app.getPath('userData'), 'Recovery'));

ipcMain.handle('recovery:save', (e, file, text) => {
  if (!trusted(e) || !validPath(file) || !canWrite(file) || typeof text !== 'string' || text.length > MAX_READ) return false;
  return stateOperation(async () => {
    try { await recovery().saveAsync(path.resolve(file), text); return true; } catch { return false; }
  });
});
ipcMain.handle('recovery:remove', (e, file) => {
  if (!trusted(e) || !validPath(file)) return false;
  return stateOperation(async () => {
    try { await recovery().removeAsync(path.resolve(file)); return true; } catch { return false; }
  });
});
ipcMain.handle('recovery:list', (e) => {
  if (!trusted(e)) return [];
  return stateOperation(async () => {
    try { return (await recovery().listAsync()).filter((entry) => validPath(entry.path)); } catch { return []; }
  });
});

const EXPORT_CSP = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; base-uri \'none\'; form-action \'none\'">';
const pdfSources = new Set();

/** PDF использует отдельное разделение сессии и блокирует загрузки вне текущего исходного HTML. */
ipcMain.handle('export:save', async (e, name, kind, html) => {
  if (!trusted(e) || typeof name !== 'string' || typeof html !== 'string' || html.length > 64 * 1024 * 1024
      || (kind !== 'html' && kind !== 'pdf')) return refuse;
  const result = await dialog.showSaveDialog(win, {
    title: T(kind === 'pdf' ? 'Экспорт в PDF…' : 'Экспорт в HTML…'),
    defaultPath: path.join(app.getPath('documents'), path.basename(name, path.extname(name)) + '.' + kind),
    filters: [{ name: kind.toUpperCase(), extensions: [kind] }],
  });
  if (result.canceled || !result.filePath) return { ok: false, code: 'ECANCEL' };
  const file = /\.[^.\\/]+$/.test(result.filePath) ? result.filePath : result.filePath + '.' + kind;
  const target = canonicalPath(file);
  if (!target || isAppStatePath(target)) return refuse;
  const protectedHtml = '<!doctype html>' + EXPORT_CSP + html.replace(/^\s*<!doctype\s+html\s*>/i, '');
  let dir;
  let sourceURL;
  let printer;
  try {
    let data = protectedHtml;
    if (kind === 'pdf') {
      dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'grizzly-export-'));
      const temp = path.join(dir, 'document.html');
      await fs.promises.writeFile(temp, protectedHtml, { mode: 0o600, flag: 'wx' });
      sourceURL = pathToFileURL(temp).href;
      pdfSources.add(sourceURL);
      printer = new BrowserWindow({ show: false, webPreferences: {
        partition: 'grizzly-pdf', nodeIntegration: false, sandbox: true, javascript: false, contextIsolation: true,
      } });
      const { webContents } = printer;
      webContents.session.webRequest.onBeforeRequest((request, respond) => {
        respond({ cancel: !(request.resourceType === 'mainFrame' && pdfSources.has(request.url))
          && !request.url.startsWith('data:') });
      });
      webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      webContents.on('will-navigate', (event) => event.preventDefault());
      webContents.on('will-redirect', (event) => event.preventDefault());
      await printer.loadFile(temp);
      data = await webContents.printToPDF({ pageSize: 'A4', printBackground: true });
    }
    await fileio.replaceFileAsync(target, data, false);
    return { ok: true, path: file };
  } catch (err) {
    return { ok: false, code: err.code || 'EWRITE' };
  } finally {
    if (printer && !printer.isDestroyed()) printer.destroy();
    if (sourceURL) pdfSources.delete(sourceURL);
    if (dir) await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
});

const libraryPath = () => path.join(app.getPath('userData'), 'library.json');
const MAX_LIBRARY_BYTES = 20 * 1024 * 1024;

/** Метаданные библиотеки остаются доступными при миграции старого формата и не являются источником прав. */
ipcMain.handle('library:load', (e) => {
  if (!trusted(e)) return null;
  return stateOperation(async () => {
    try {
      const { buf } = await fileio.readFileSnapshot(libraryPath(), MAX_LIBRARY_BYTES);
      return buf.toString('utf8');
    } catch { return null; }
  });
});

ipcMain.handle('library:save', (e, json) => {
  if (!trusted(e) || typeof json !== 'string' || Buffer.byteLength(json) > MAX_LIBRARY_BYTES) return false;
  try {
    const library = JSON.parse(json);
    if (!library || !Array.isArray(library.files) || !Array.isArray(library.folders)) return false;
    if (library.files.some((file) => !validPath(file?.path))
        || library.folders.some((folder) => !folder || (folder.sourcePath && !absolutePath(folder.sourcePath)))) return false;
    if (library.history !== undefined && (!Array.isArray(library.history)
        || library.history.some((file) => !validPath(file?.path)))) return false;
  } catch { return false; }
  return stateOperation(async () => {
    try { await fileio.writeAtomic(libraryPath(), json); return true; } catch { return false; }
  });
});

// ---- Lifecycle ----------------------------------------------------------

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
    deliver(filesFromArgv(argv));
  });

  app.whenReady().then(() => {
    loadAccess();
    void pruneUpdates();
    pendingFiles = filesFromArgv(process.argv);
    approve(pendingFiles);
    languagePref = loadLanguage();
    buildMenu();
    createWindow();
    app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
  });

  let finishQuit = false;
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', (event) => {
    if (finishQuit) return;
    event.preventDefault();
    stateWrites.then(async () => {
      if (downloadedUpdate) await updater.removeDownload(downloadedUpdate.file);
    }).finally(() => {
      finishQuit = true;
      app.quit();
    });
  });
}

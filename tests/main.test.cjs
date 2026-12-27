// Tests the main-process helpers (encoding round trips, path validation) without launching Electron.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const os = require('node:os');
const { createRequire } = require('node:module');
const mainPath = path.join(__dirname, '..', 'electron', 'main.js');
const src = fs.readFileSync(mainPath, 'utf8');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'grizzly-main-test-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

function loadMain({ dataDir, openFiles = [], openDirs = [], saveFile, BrowserWindow } = {}) {
  const handlers = new Map();
  const app = {
    getPath: () => dataDir, getLocale: () => 'en', requestSingleInstanceLock: () => true,
    on() {}, quit() {}, whenReady: () => ({ then() {} }), getVersion: () => '0',
  };
  const native = {
    app, BrowserWindow,
    ipcMain: { handle: (name, handler) => handlers.set(name, handler), on() {} },
    dialog: {
      showOpenDialog: async (_window, options) => ({
        canceled: false, filePaths: options.properties.includes('openDirectory') ? openDirs : openFiles,
      }),
      showSaveDialog: async () => ({ canceled: !saveFile, filePath: saveFile }),
    },
  };
  const realRequire = createRequire(mainPath);
  const ctx = vm.createContext({
    require: (name) => name === 'electron' ? native : realRequire(name),
    process, console, Buffer, TextDecoder, setTimeout, clearTimeout, __dirname: path.dirname(mainPath),
  });
  const helpers = vm.runInContext(`${src}
({ encodeTextAsync, readTextAsync, validPath, rtfToText, textToRtf, templateFor,
    EXTENSIONS, INDEX_URL, trusted, approveRead, approve, approveDir, canRead, canWrite, isUnderApprovedDir,
    loadAccess,
    setWindow(value) { win = value; },
  })`, ctx);
  const senderFrame = { url: helpers.INDEX_URL };
  const sender = { mainFrame: senderFrame };
  const event = { sender, senderFrame };
  const invoke = (name, ...args) => handlers.get(name)(event, ...args);
  return { ...helpers, event, invoke, handlers, attach: () => helpers.setWindow({ isDestroyed: () => false, webContents: sender }) };
}

const api = loadMain({ dataDir: path.join(tmp, 'helpers-data') });

test('main.js helpers load', () => assert.ok(api.encodeTextAsync && api.readTextAsync));

test('path validation rejects relative paths and unsupported types', () => {
  assert.strictEqual(api.validPath('/etc/passwd'), false);
  assert.strictEqual(api.validPath('relative.md'), false);
  assert.strictEqual(api.validPath('/tmp/a.md'), true);
  assert.strictEqual(api.validPath('/tmp/a.md\0.exe'), false);
});

test('encodings and UTF-8 BOM round trip', async () => {
  const file = path.join(tmp, 'encoded.txt');
  for (const [enc, text] of [['UTF-8', 'Привет, мир'], ['Windows-1251', 'Привет'], ['UTF-16', 'Привет']]) {
    fs.writeFileSync(file, await api.encodeTextAsync(text, enc, file));
    const back = await api.readTextAsync(file);
    assert.strictEqual(back.text, text, enc);
    assert.strictEqual(back.encoding, enc);
  }
  fs.writeFileSync(file, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('text')]));
  const next = await api.encodeTextAsync('new text', 'UTF-8', file);
  assert.ok(next.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])));
  await assert.rejects(() => api.encodeTextAsync('日本', 'Windows-1251', file), /unmappable/);
});

test('rtf text survives a round trip', () => {
  assert.strictEqual(api.rtfToText(api.textToRtf('Hello {x}\nПривет')).trim(), 'Hello {x}\nПривет');
});

test('new file templates and code extensions', () => {
  assert.strictEqual(api.templateFor('json'), '{\n  \n}\n');
  assert.strictEqual(api.templateFor('xyz'), '');
  assert.ok(api.templateFor('html').startsWith('<!DOCTYPE html>'));
  for (const ext of ['py', 'swift', 'cpp', 'cs', 'js', 'ts', 'css', 'php']) assert.ok(api.EXTENSIONS.includes(ext), ext);
});

test('IPC read and write permissions are tracked separately', () => {
  const ro = path.join(tmp, 'grizzly-ro.md');
  const rw = path.join(tmp, 'grizzly-rw.md');
  const dir = path.join(tmp, 'grizzly-dir');
  assert.strictEqual(api.canRead(ro), false);
  assert.strictEqual(api.canWrite(ro), false);
  api.approveRead([ro]);
  assert.strictEqual(api.canRead(ro), true);
  assert.strictEqual(api.canWrite(ro), false, 'read approval must not grant write access');
  api.approve([rw]);
  assert.strictEqual(api.canRead(rw), true);
  assert.strictEqual(api.canWrite(rw), true);
  api.approveDir([dir]);
  assert.strictEqual(api.isUnderApprovedDir(path.join(dir, 'sub', 'a.md')), true);
  assert.strictEqual(api.isUnderApprovedDir(dir + '-other/a.md'), false);
  assert.strictEqual(api.trusted({ senderFrame: { url: api.INDEX_URL } }), false, 'trusted requires live main window');
});

test('native grants survive restart; library, sessions and drafts carry metadata only', async () => {
  const dataDir = path.join(tmp, 'permission-test-data');
  const approved = path.join(tmp, 'chosen.md');
  const unrelated = path.join(tmp, 'unrelated.md');
  fs.writeFileSync(approved, 'chosen');
  fs.writeFileSync(unrelated, 'unrelated');
  const first = loadMain({ dataDir, openFiles: [approved] });
  assert.strictEqual(first.handlers.get('app:info')(first.event), null);
  first.attach();
  assert.deepStrictEqual(await first.invoke('dialog:open'), [approved]);
  assert.strictEqual(await first.invoke('session:save', { paths: [unrelated] }), false);
  assert.strictEqual(await first.invoke('session:save', { paths: [approved], mode: 'edit', focus: 'right' }), true);
  assert.strictEqual(await first.invoke('library:save', JSON.stringify({
    files: [{ path: approved }, { path: unrelated }],
    history: [{ path: unrelated }],
    folders: [],
  })), true);

  const second = loadMain({ dataDir });
  second.attach();
  second.loadAccess();
  assert.ok(await second.invoke('library:load'));
  const snapshot = await second.invoke('session:take');
  assert.deepStrictEqual(Array.from(snapshot.paths), [approved]);
  assert.strictEqual(snapshot.focus, 'right');
  assert.strictEqual(await second.invoke('session:take'), null);
  assert.strictEqual((await second.invoke('file:read', approved)).text, 'chosen');
  assert.strictEqual((await second.invoke('file:read', unrelated)).code, 'EACCES');
  assert.strictEqual((await second.invoke('file:write', unrelated, 'unrelated', 'UTF-8')).code, 'EACCES');
  const metadata = await second.invoke('file:mtimes', [unrelated]);
  assert.strictEqual(metadata[unrelated], null);

  fs.writeFileSync(path.join(dataDir, 'session.json'), JSON.stringify({ open: [approved, unrelated], date: Date.now() }));
  const legacy = await second.invoke('session:take');
  assert.deepStrictEqual(Array.from(legacy.paths), [approved, null]);

  const store = new (require('../electron/fileio').RecoveryStore)(path.join(dataDir, 'Recovery'));
  await store.saveAsync(unrelated, 'old draft');
  assert.strictEqual((await second.invoke('recovery:list'))[0].text, 'old draft');
  assert.strictEqual((await second.invoke('file:read', unrelated)).code, 'EACCES');
  assert.strictEqual(await second.invoke('recovery:remove', unrelated), true);
});

test('folder grants follow canonical containment, and explicit grants pin the target', { skip: process.platform === 'win32' }, async () => {
  const root = path.join(tmp, 'folder-approved');
  const outside = path.join(tmp, 'folder-other');
  const dataDir = path.join(root, 'app-state');
  fs.mkdirSync(root);
  fs.mkdirSync(outside);
  const own = path.join(root, 'note.md');
  const other = path.join(outside, 'note.md');
  const linked = path.join(root, 'outside.md');
  fs.writeFileSync(own, 'public example');
  fs.writeFileSync(other, 'unrelated example');
  fs.symlinkSync(other, linked);
  fs.symlinkSync(outside, path.join(root, 'subfolder'));
  const runtime = loadMain({ dataDir, openDirs: [root] });
  runtime.attach();
  await runtime.invoke('dialog:openFolder');
  assert.strictEqual((await runtime.invoke('file:read', own)).text, 'public example');
  assert.strictEqual((await runtime.invoke('file:read', linked)).code, 'EACCES');
  assert.strictEqual(await runtime.invoke('fs:scanDir', path.join(root, 'subfolder')), null);
  assert.strictEqual((await runtime.invoke('file:read', path.join(dataDir, 'file-access.json'))).code, 'EACCES');
  assert.strictEqual(await runtime.canWrite(path.join(root, 'new.md')), true);

  runtime.approve([linked]);
  assert.strictEqual((await runtime.invoke('file:read', linked)).text, 'unrelated example');
  fs.unlinkSync(linked);
  fs.symlinkSync(own, linked);
  // Указатель теперь находится в явно разрешённой папке и доступен по её разрешению.
  assert.strictEqual((await runtime.invoke('file:read', linked)).text, 'public example');
  const separate = loadMain({ dataDir: path.join(tmp, 'exact-data'), openFiles: [linked] });
  separate.attach();
  await separate.invoke('dialog:open');
  fs.unlinkSync(linked);
  fs.symlinkSync(other, linked);
  assert.strictEqual((await separate.invoke('file:read', linked)).code, 'EACCES');
});

test('library search keeps real paths and stops an obsolete request', async () => {
  const note = path.join(tmp, 'search.md');
  fs.writeFileSync(note, 'one\r\nNeedle marker\nthree');
  const runtime = loadMain({ dataDir: path.join(tmp, 'search-data'), openFiles: [note] });
  runtime.attach();
  await runtime.invoke('dialog:open');
  const obsolete = runtime.invoke('file:searchInFiles', [note], 'one', {});
  const replacement = runtime.invoke('file:searchInFiles', [note], '^needle', { regex: true });
  assert.strictEqual((await obsolete).length, 0);
  assert.deepStrictEqual(Array.from(await replacement), [{ path: note, line: 1, preview: 'Needle marker' }]);
});

test('Markdown attachments accept raster data in the document directory only', async () => {
  const root = path.join(tmp, 'markdown-attachments');
  fs.mkdirSync(root);
  const note = path.join(root, 'note.md');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a/OQAAAAASUVORK5CYII=', 'base64');
  fs.writeFileSync(note, '# Note');
  fs.writeFileSync(path.join(root, 'image file.png'), png);
  fs.writeFileSync(path.join(root, 'incorrect.png'), 'not a PNG');
  const runtime = loadMain({ dataDir: path.join(tmp, 'image-state'), openFiles: [note] });
  runtime.attach();
  assert.strictEqual(await runtime.invoke('file:readMarkdownImage', note, 'image%20file.png'), null);
  await runtime.invoke('dialog:open');
  assert.strictEqual(await runtime.invoke('file:readMarkdownImage', note, 'image%20file.png'), 'data:image/png;base64,' + png.toString('base64'));
  assert.strictEqual(await runtime.invoke('file:readMarkdownImage', note, 'incorrect.png'), null);
  assert.strictEqual(await runtime.invoke('file:readMarkdownImage', note, 'https://example.test/image.png'), null);
});

test('PDF renderer is isolated and only opens its temporary input', async () => {
  let filter;
  let source;
  let printArgs;
  class Printer {
    constructor(options) {
      assert.strictEqual(options.webPreferences.partition, 'grizzly-pdf');
      assert.strictEqual(options.webPreferences.javascript, false);
      this.webContents = {
        session: { webRequest: { onBeforeRequest: (value) => { filter = value; } } },
        printToPDF: async (args) => { printArgs = args; return Buffer.from('%PDF-mock'); },
        setWindowOpenHandler() {}, on() {},
      };
    }
    async loadFile(file) {
      source = file;
      assert.match(fs.readFileSync(file, 'utf8'), /Content-Security-Policy/);
      const doesCancel = (url) => {
        let value;
        filter({ url, resourceType: 'mainFrame' }, (result) => { value = result.cancel; });
        return value;
      };
      assert.strictEqual(doesCancel(require('node:url').pathToFileURL(file).href), false);
      assert.strictEqual(doesCancel('https://example.test/safe-test'), true);
    }
    isDestroyed() { return false; }
    destroy() {}
  }
  const output = path.join(tmp, 'rendered.pdf');
  const runtime = loadMain({ dataDir: path.join(tmp, 'pdf-data'), saveFile: output, BrowserWindow: Printer });
  runtime.attach();
  const result = await runtime.invoke('export:save', 'example.md', 'pdf', '<!doctype html><html><p>PDF text</p></html>');
  assert.strictEqual(result.ok, true);
  assert.strictEqual(printArgs.pageSize, 'A4');
  assert.strictEqual(fs.readFileSync(output, 'utf8'), '%PDF-mock');
  assert.strictEqual(fs.existsSync(path.dirname(source)), false);
});

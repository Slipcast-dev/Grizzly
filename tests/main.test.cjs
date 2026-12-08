// Tests the main-process helpers (encoding round trips, path validation) without launching Electron.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'electron', 'main.js'), 'utf8');
const stub = new Proxy(() => stub, { get: () => stub, apply: () => stub });
const app = {
  getPath: () => require('node:os').tmpdir(), getLocale: () => 'en', requestSingleInstanceLock: () => true,
  on() {}, quit() {}, whenReady: () => ({ then() {} }), setPath() {}, getVersion: () => '0',
};
const sandboxRequire = (name) => (name === 'fs' || name === 'path' || name === 'crypto' || name === 'url' ? require(name) : name === './fileio' ? require('../electron/fileio') : (name === './strings-en.json' ? {} : { app, BrowserWindow: stub, Menu: stub, dialog: stub, ipcMain: { handle() {}, on() {} }, shell: stub, nativeTheme: stub }));
const ctx = { require: sandboxRequire, process, console, Buffer, TextDecoder, __dirname: path.join(__dirname, '..', 'electron') };
vm.createContext(ctx);
let api;
try {
  // main.js touches `app` at load time; the stub swallows it. Helpers are read from the same script scope.
  api = vm.runInContext(`${src}\n({ encodeText, readText, readTextAsync, validPath, rtfToText, textToRtf, templateFor, EXTENSIONS, INDEX_URL, trusted, approveRead, approve, approveDir, canRead, canWrite, isUnderApprovedDir })`, ctx);
} catch (err) { console.error('main.js did not load:', err); api = null; }

test('main.js helpers load', () => assert.ok(api.encodeText && api.readTextAsync));

test('path validation rejects relative paths and unsupported types', () => {
  assert.strictEqual(api.validPath('/etc/passwd'), false);
  assert.strictEqual(api.validPath('relative.md'), false);
  assert.strictEqual(api.validPath('/tmp/a.md'), true);
  assert.strictEqual(api.validPath('/tmp/a.md\0.exe'), false);
});

test('encodings round trip', () => {
  const tmp = path.join(require('node:os').tmpdir(), 'grizzly-enc-' + process.pid);
  for (const [enc, text] of [['UTF-8', 'Привет, мир'], ['Windows-1251', 'Привет'], ['UTF-16', 'Привет']]) {
    fs.writeFileSync(tmp + '.txt', api.encodeText(text, enc, tmp + '.txt'));
    const back = api.readText(tmp + '.txt');
    assert.strictEqual(back.text, text, enc);
    assert.strictEqual(back.encoding, enc);
  }
  assert.throws(() => api.encodeText('日本', 'Windows-1251', tmp), /unmappable/);
  fs.rmSync(tmp + '.txt', { force: true });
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
  const ro = path.resolve('/tmp/grizzly-ro.md');
  const rw = path.resolve('/tmp/grizzly-rw.md');
  const dir = path.resolve('/tmp/grizzly-dir');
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

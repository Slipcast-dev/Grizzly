// Запускает настоящее окно Electron с временным профилем и проверяет путь от интерфейса до локального файла.
const { app } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'grizzly-smoke-'));
const userData = path.join(temp, 'profile');
fs.mkdirSync(userData);
app.setPath('appData', temp);
app.setPath('userData', userData);
const source = path.join(temp, 'smoke-source.md');
const target = path.join(temp, 'smoke-target.md');
const original = '# Smoke\r\n\r\n[[smoke-target]]\r\n\r\n- [ ] #smoke-task\r\n\r\n'
  + '![pixel](pixel.gif) ![remote](https://example.invalid/pixel.gif)\r\n';
fs.writeFileSync(source, original);
fs.writeFileSync(target, '# Target\n');
fs.writeFileSync(path.join(temp, 'pixel.gif'), Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'));
process.argv.push(source, target);

async function waitFor(predicate, label) {
  const expires = Date.now() + 10000;
  do {
    if (await predicate()) return;
    await delay(50);
  } while (Date.now() < expires);
  throw new Error('Timed out waiting for ' + label);
}

app.once('browser-window-created', (_e, win) => {
  const failures = [];
  win.webContents.on('console-message', ({ level, message, lineNumber, sourceId }) => {
    if (level === 'error') failures.push(`${message} (${sourceId}:${lineNumber})`);
  });
  win.webContents.on('did-fail-load', (_event, code, description) => failures.push(`${code}: ${description}`));
  win.webContents.on('preload-error', (_event, script, error) => failures.push(`${script}: ${error.message}`));

  win.webContents.once('did-finish-load', async () => {
    const run = (code) => win.webContents.executeJavaScript(code);
    try {
      await waitFor(() => run("typeof App !== 'undefined' && App.documents.some(d => d.name === 'smoke-target.md')"), 'CLI documents');
      await run("App.openLibraryFile(Library.resolveWikilink('smoke-source').id)");
      await waitFor(() => run("!!document.querySelector('.md-task')"), 'task control');
      assert.match(await run("document.querySelector('.status').textContent"), /CRLF/);
      assert.equal(await run("SidebarUI.query = '#smoke-task'; matchesQuery(Library.resolveWikilink('smoke-source'))"), true);
      await waitFor(() => run("document.querySelector('.md-image img')?.naturalWidth === 1"), 'local Markdown image');
      assert.equal(await run("document.querySelectorAll('.md-image img').length"), 1);
      assert.equal(await run("buildExportHtml(App.current, App.textFor(App.current)).then(html => html.includes('data:image/gif;base64,') && !html.includes('src=\\\"https:'))"), true);
      await run("document.querySelector('.md-task').click()");
      await waitFor(() => fs.readFileSync(source, 'utf8') !== original, 'checkbox saving to disk');
      assert.equal(fs.readFileSync(source, 'utf8'), original.replace('- [ ]', '- [x]'));
      await waitFor(() => run('!App.isDirty(App.current)'), 'updating the document after saving');
      await run("document.querySelector('a.wikilink').dispatchEvent(new MouseEvent('click', { bubbles: true, altKey: true }))");
      await waitFor(() => run("App.isSplit && App.doc('right').name === 'smoke-target.md'"), 'Alt wikilink');
      await waitFor(() => run("!!document.querySelector('[data-pane=right] .backlink-chip')"), 'backlink');
      await run("document.querySelector('[data-pane=right] .backlink-chip').click()");
      await waitFor(() => run("App.doc('right').name === 'smoke-source.md'"), 'backlink navigation');
      assert.deepEqual(failures, []);
      console.log('Electron smoke: opened files, checked CRLF, inline tags, images, tasks, wikilinks and backlinks.');
    } catch (error) {
      console.error(error, failures);
      process.exitCode = 1;
    } finally {
      win.destroy();
      try { fs.rmSync(temp, { recursive: true, force: true, maxRetries: 2 }); } catch { /* Файлы профиля ещё могут закрываться. */ }
      app.exit(process.exitCode || 0);
    }
  });
});

require('../main.js');

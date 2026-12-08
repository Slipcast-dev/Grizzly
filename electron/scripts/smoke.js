// Launches the real app, waits for it to settle and asserts that the renderer loaded without errors.
// Run: npx electron scripts/smoke.js <files...>
const { app } = require('electron');
require('../main.js');

let failed = false;

app.on('browser-window-created', (_e, win) => {
  win.webContents.on('console-message', (_ev, level, message, line, source) => {
    console.log(`[renderer:${level}] ${message} (${source}:${line})`);
    if (level >= 3) failed = true;
  });
  win.webContents.on('did-fail-load', (_ev, code, desc) => {
    console.error('did-fail-load', code, desc);
    failed = true;
  });
  win.webContents.on('preload-error', (_ev, p, err) => {
    console.error('preload-error', p, err);
    failed = true;
  });
  setTimeout(async () => {
    try {
      const raw = await win.webContents.executeJavaScript(`(async () => JSON.stringify({
        docs: App.documents.map(d => d.name + ':' + d.type + ':' + d.encoding),
        library: Library.data.files.map(f => f.path),
        title: document.title,
        errors: App.errorMessage,
      }))()`);
      console.log('STATE', raw);
      const state = JSON.parse(raw);
      if (state.errors || !Array.isArray(state.docs) || state.docs.length === 0) {
        console.error('Smoke assertion failed:', state);
        failed = true;
      }
    } catch (err) {
      console.error('STATE failed', err.message);
      failed = true;
    }
    app.exit(failed ? 1 : 0);
  }, 5000);
});

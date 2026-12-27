// Поиск изолирован от Electron main: долгую регулярку можно аварийно остановить.
const { parentPort, workerData } = require('worker_threads');
const { readTextAsync } = require('./fileio');

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_HITS = 300;

async function search({ files, query, options }) {
  const { caseSensitive, wholeWord, regex } = options;
  let re = null;
  if (regex || wholeWord) {
    try {
      const pattern = regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      re = new RegExp(wholeWord ? `\\b(?:${pattern})\\b` : pattern, caseSensitive ? 'u' : 'iu');
    } catch { return []; }
  }
  const needle = caseSensitive ? query : query.toLowerCase();
  const results = [];

  for (const { file, target } of files) {
    if (results.length >= MAX_HITS) break;
    let text;
    try { ({ text } = await readTextAsync(target, MAX_FILE_BYTES, file)); } catch { continue; }
    const lines = text.split(/\r\n|\r|\n/);
    for (let line = 0; line < lines.length && results.length < MAX_HITS; line++) {
      const value = lines[line];
      const hit = re ? re.test(value) : (caseSensitive ? value.includes(needle) : value.toLowerCase().includes(needle));
      if (!hit) continue;
      const trimmed = value.trim();
      results.push({ path: file, line, preview: trimmed.length > 180 ? trimmed.slice(0, 180) + '…' : trimmed });
    }
  }
  return results;
}

search(workerData).then((results) => parentPort.postMessage(results));

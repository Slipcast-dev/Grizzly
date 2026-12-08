// Verifies that Russian and English Localizable.strings stay in sync and Electron's generated tables are up to date.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

function parseStrings(file) {
  const map = new Map();
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = /^"(.*)" = "(.*)";$/.exec(line);
    if (!m) continue;
    map.set(JSON.parse('"' + m[1] + '"'), JSON.parse('"' + m[2] + '"'));
  }
  return map;
}

test('ru.lproj and en.lproj Localizable.strings have matching keys', () => {
  const ru = parseStrings(path.join(root, 'resources', 'ru.lproj', 'Localizable.strings'));
  const en = parseStrings(path.join(root, 'resources', 'en.lproj', 'Localizable.strings'));
  const missingInEn = [...ru.keys()].filter((k) => !en.has(k));
  const missingInRu = [...en.keys()].filter((k) => !ru.has(k));
  assert.deepStrictEqual(missingInEn, [], `Keys missing in en.lproj: ${missingInEn.join(', ')}`);
  assert.deepStrictEqual(missingInRu, [], `Keys missing in ru.lproj: ${missingInRu.join(', ')}`);
});

test('electron/strings-en.json and renderer/strings-en.js contain all en.lproj entries', () => {
  const en = parseStrings(path.join(root, 'resources', 'en.lproj', 'Localizable.strings'));
  const jsonTable = JSON.parse(fs.readFileSync(path.join(root, 'electron', 'strings-en.json'), 'utf8'));
  const jsRaw = fs.readFileSync(path.join(root, 'electron', 'renderer', 'strings-en.js'), 'utf8');
  assert.ok(jsRaw.startsWith('window.STRINGS_EN = '), 'strings-en.js header');
  const jsTable = JSON.parse(jsRaw.slice('window.STRINGS_EN = '.length).replace(/;\s*$/, ''));
  assert.deepStrictEqual(jsTable, jsonTable, 'strings-en.js and strings-en.json must match (run npm run strings)');
  for (const [k, v] of en.entries()) {
    assert.strictEqual(jsonTable[k], v, `Missing or stale Electron translation for "${k}" (run npm run strings)`);
  }
});

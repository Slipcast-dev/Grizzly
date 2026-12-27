// File helpers shared by the main process and the tests (no Electron imports here).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/** 8-bit Cyrillic encodings: [name shown in the app, WHATWG label]. */
const EIGHT_BIT = [['Windows-1251', 'windows-1251'], ['KOI8-R', 'koi8-r'], ['CP866', 'ibm866']];

/** Windows-1251, KOI8-R and CP866 decode almost any bytes, so the right one is the reading that looks most like
 *  Russian: many lowercase letters, few capitals and no box-drawing characters.
 *  Returns null when no reading has Cyrillic letters (the caller then falls back to ISO-8859-1). */
function detectCyrillic(buf) {
  let best = null;
  for (const [name, label] of EIGHT_BIT) {
    const text = new TextDecoder(label).decode(buf);
    let score = 0;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      if ((c >= 0x430 && c <= 0x44f) || c === 0x451) score += 2;
      else if ((c >= 0x410 && c <= 0x42f) || c === 0x401) score -= 1;
      else if (c >= 0x2500 && c <= 0x259f) score -= 6;
    }
    if (!best || score > best.score) best = { text, encoding: name, score };
  }
  return best && best.score > 0 ? { text: best.text, encoding: best.encoding } : null;
}

const tables = new Map();
/** Encodes text in an 8-bit encoding; throws EENCODE for a character the encoding cannot hold. */
function encode8(text, name) {
  const entry = EIGHT_BIT.find(([n]) => n === name);
  if (!entry) throw Object.assign(new Error('unsupported encoding'), { code: 'EENCODE' });
  let table = tables.get(name);
  if (!table) {
    table = new Map();
    const dec = new TextDecoder(entry[1]);
    for (let b = 0x80; b < 256; b++) table.set(dec.decode(Uint8Array.of(b)), b);
    tables.set(name, table);
  }
  const out = [];
  for (const ch of text) {
    const code = ch.codePointAt(0);
    const byte = code < 0x80 ? code : table.get(ch);
    if (byte === undefined) throw Object.assign(new Error('unmappable character'), { code: 'EENCODE' });
    out.push(byte);
  }
  return Buffer.from(out);
}

/** ISO-8859-1: every byte is the character with the same number. */
function encodeLatin1(text) {
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) > 255) throw Object.assign(new Error('unmappable character'), { code: 'EENCODE' });
  }
  return Buffer.from(text, 'latin1');
}

/** True when `file` exists on disk and its mtime differs from `expectedMtimeMs`. */
function isModifiedOnDisk(file, expectedMtimeMs) {
  if (expectedMtimeMs == null) return false;
  try {
    const stat = fs.statSync(file);
    return Math.abs(stat.mtimeMs - expectedMtimeMs) > 0.5;
  } catch {
    return false;
  }
}

/** Writes the data so that a crash never leaves half a file, and the file stays the same file: a symbolic link keeps
 *  pointing where it did and the permissions stay. Never falls back to truncating the original in place: if atomic
 *  replacement fails, the original file is preserved and the error is rethrown. */
function replaceFile(file, data) {
  let target = file;
  try { target = fs.realpathSync(file); } catch { /* a new file */ }
  if (!fs.existsSync(target)) { fs.writeFileSync(target, data); return; }
  const mode = fs.statSync(target).mode & 0o7777;
  const temp = path.join(path.dirname(target), `.grizzly-${crypto.randomUUID()}.tmp`);
  try {
    fs.writeFileSync(temp, data, { mode });
    fs.chmodSync(temp, mode);
    fs.renameSync(temp, target);
  } catch (err) {
    try { fs.rmSync(temp, { force: true }); } catch { /* ignore */ }
    throw err;
  }
}

/** Replaces `file` only if its modification time still matches `expectedMtimeMs`; otherwise throws ECONFLICT. */
function replaceFileIfUnchanged(file, data, expectedMtimeMs) {
  if (isModifiedOnDisk(file, expectedMtimeMs)) {
    throw Object.assign(new Error('file modified on disk'), { code: 'ECONFLICT' });
  }
  replaceFile(file, data);
}

/** Проверяет наличие даже висячего симлинка. Ошибки доступа остаются отличимы от отсутствия. */
async function pathExists(file) {
  try { await fs.promises.lstat(file); return true; } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    return false;
  }
}

/** Async version of isModifiedOnDisk. */
async function isModifiedOnDiskAsync(file, expectedMtimeMs) {
  if (expectedMtimeMs == null) return false;
  try {
    const stat = await fs.promises.stat(file);
    return Math.abs(stat.mtimeMs - expectedMtimeMs) > 0.5;
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    return true;
  }
}

/** Записывает через приватный временный файл, чтобы не оставлять частично сохранённый JSON. */
async function writeAtomic(file, data, mode = 0o600) {
  const temp = path.join(path.dirname(file), `.grizzly-${crypto.randomUUID()}.tmp`);
  try {
    await fs.promises.writeFile(temp, data, { mode, flag: 'wx' });
    await fs.promises.chmod(temp, mode);
    await fs.promises.rename(temp, file);
  } finally { await fs.promises.rm(temp, { force: true }).catch(() => {}); }
}

/** Async atomic file replacement. Main передаёт уже проверенный путь и запрещает разрешать его повторно. */
async function replaceFileAsync(file, data, resolveLinks = true) {
  let target = file;
  if (resolveLinks) {
    try { target = await fs.promises.realpath(file); } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
  }
  let stat;
  try { stat = await fs.promises.lstat(target); } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    await fs.promises.writeFile(target, data, { flag: 'wx' });
    return;
  }
  if (!stat.isFile()) throw Object.assign(new Error('destination is not a regular file'), { code: 'EACCES' });
  await writeAtomic(target, data, stat.mode & 0o7777);
}

/** Async version of replaceFileIfUnchanged. */
async function replaceFileIfUnchangedAsync(file, data, expectedMtimeMs, resolveLinks = true) {
  if (await isModifiedOnDiskAsync(file, expectedMtimeMs)) {
    throw Object.assign(new Error('file modified on disk'), { code: 'ECONFLICT' });
  }
  await replaceFileAsync(file, data, resolveLinks);
}

/** Crash recovery: unsaved text is copied to disk a moment after it is typed, one small JSON file per document,
 *  and removed as soon as the text is saved or discarded. */
class RecoveryStore {
  constructor(dir) { this.dir = dir; }

  fileFor(p) { return path.join(this.dir, crypto.createHash('sha256').update(p).digest('hex') + '.json'); }

  save(p, text) {
    fs.mkdirSync(this.dir, { recursive: true });
    const target = this.fileFor(p);
    const tmp = target + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ path: p, text, date: Date.now() }));
    fs.renameSync(tmp, target);
  }

  remove(p) { try { fs.rmSync(this.fileFor(p), { force: true }); } catch { /* ignore */ } }

  list() {
    let names = [];
    try { names = fs.readdirSync(this.dir).filter((n) => n.endsWith('.json')); } catch { return []; }
    const out = [];
    for (const n of names) {
      try {
        const e = JSON.parse(fs.readFileSync(path.join(this.dir, n), 'utf8'));
        if (typeof e.path === 'string' && typeof e.text === 'string') out.push(e);
      } catch { /* a damaged entry is skipped */ }
    }
    return out.sort((a, b) => a.date - b.date);
  }

  async saveAsync(p, text) {
    await fs.promises.mkdir(this.dir, { recursive: true });
    await writeAtomic(this.fileFor(p), JSON.stringify({ path: p, text, date: Date.now() }));
  }

  async removeAsync(p) { await fs.promises.rm(this.fileFor(p), { force: true }); }

  async listAsync() {
    let files;
    try { files = await fs.promises.readdir(this.dir, { withFileTypes: true }); } catch (err) {
      if (err.code === 'ENOENT') return [];
      throw err;
    }
    const entries = [];
    for (const file of files) {
      if (!file.isFile() || !/^[a-f0-9]{64}\.json$/.test(file.name)) continue;
      try {
        const { buf } = await readFileSnapshot(path.join(this.dir, file.name), 1024 * 1024 * 1024);
        const entry = JSON.parse(buf.toString('utf8'));
        if (typeof entry.path === 'string' && typeof entry.text === 'string'
            && path.basename(this.fileFor(entry.path)) === file.name) entries.push(entry);
      } catch { /* Один повреждённый черновик не блокирует остальные. */ }
    }
    return entries.sort((a, b) => a.date - b.date);
  }

}

const decode = (buf, label) => new TextDecoder(label).decode(buf);

function rtfToText(src) {
  // Minimal RTF reader: keeps text, paragraphs, \'hh and \uN escapes, drops control words and hidden groups.
  const skip = new Set(['fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'header', 'footer', 'object', 'themedata',
    'colorschememapping', 'latentstyles', 'datastore', 'listtable', 'listoverridetable', 'rsidtbl', 'generator']);
  const cp = /\\ansicpg(\d+)/.exec(src);
  const codepage = cp ? 'windows-' + cp[1] : 'windows-1252';
  // One entry per open group: whether its text is ignored, and the \uc value in force.
  const stack = [{ ignored: false, uc: 1 }];
  let out = '';
  let i = 0;
  const hexBytes = [];
  const flushHex = () => {
    if (!hexBytes.length) return;
    try { out += decode(Uint8Array.from(hexBytes), codepage); } catch { out += decode(Uint8Array.from(hexBytes), 'windows-1252'); }
    hexBytes.length = 0;
  };
  while (i < src.length) {
    const c = src[i];
    const top = stack[stack.length - 1];
    if (c === '{') {
      flushHex();
      // {\*\dest ...} and known destinations are ignored as a whole.
      const rest = src.slice(i + 1, i + 40);
      const dest = /^\\([a-z]+)/.exec(rest);
      stack.push({ ignored: top.ignored || rest.startsWith('\\*') || !!(dest && skip.has(dest[1])), uc: top.uc });
      i++;
    } else if (c === '}') {
      flushHex();
      if (stack.length > 1) stack.pop();
      i++;
    } else if (c === '\\') {
      const n = src[i + 1];
      if (n === "'") {
        const byte = parseInt(src.substr(i + 2, 2), 16);
        if (!top.ignored && !Number.isNaN(byte)) hexBytes.push(byte);
        i += 4;
        continue;
      }
      flushHex();
      if (n === '\\' || n === '{' || n === '}') { if (!top.ignored) out += n; i += 2; continue; }
      if (n === '~') { if (!top.ignored) out += ' '; i += 2; continue; }
      if (n === '-' || n === '_' || n === '*') { i += 2; continue; }
      const m = /^\\([a-zA-Z]+)(-?\d+)? ?/.exec(src.slice(i, i + 40));
      if (!m) { i += 2; continue; }
      const word = m[1];
      const arg = m[2] === undefined ? undefined : parseInt(m[2], 10);
      i += m[0].length;
      if (top.ignored) continue;
      if (word === 'par' || word === 'line') out += '\n';
      else if (word === 'tab') out += '\t';
      else if (word === 'emdash') out += '—';
      else if (word === 'endash') out += '–';
      else if (word === 'bullet') out += '•';
      else if (word === 'lquote') out += '‘';
      else if (word === 'rquote') out += '’';
      else if (word === 'ldblquote') out += '“';
      else if (word === 'rdblquote') out += '”';
      else if (word === 'uc' && arg !== undefined) top.uc = arg;
      else if (word === 'u' && arg !== undefined) {
        out += String.fromCharCode(arg < 0 ? arg + 65536 : arg);
        i += top.uc; // skip the ANSI fallback characters
      }
    } else if (c === '\r' || c === '\n') {
      i++;
    } else {
      flushHex();
      if (!top.ignored) out += c;
      i++;
    }
  }
  flushHex();
  return out.replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

function decodeBuffer(file, buf) {
  if (path.extname(file).toLowerCase() === '.rtf') {
    return { text: rtfToText(buf.toString('latin1')), encoding: 'RTF' };
  }
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return { text: decode(buf.subarray(3), 'utf-8'), encoding: 'UTF-8' };
  }
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) return { text: decode(buf.subarray(2), 'utf-16le'), encoding: 'UTF-16' };
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) return { text: decode(buf.subarray(2), 'utf-16be'), encoding: 'UTF-16' };
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(buf), encoding: 'UTF-8' };
  } catch { /* not UTF-8 */ }
  return detectCyrillic(buf) || { text: buf.toString('latin1'), encoding: 'ISO-8859-1' };
}

/** Читает ограниченный снимок обычного файла. Конечный симлинк после разрешения пути не открывается. */
async function readFileSnapshot(file, limit) {
  const flags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0);
  const handle = await fs.promises.open(file, flags);
  try {
    const st = await handle.stat();
    if (!st.isFile() || st.size > limit) throw Object.assign(new Error('unsupported file or size'), { code: 'EFBIG' });
    const buf = Buffer.allocUnsafe(st.size);
    let offset = 0;
    while (offset < st.size) {
      const { bytesRead } = await handle.read(buf, offset, st.size - offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    return { buf: buf.subarray(0, offset), mtimeMs: st.mtimeMs };
  } finally { await handle.close(); }
}

async function readTextAsync(file, limit, formatPath = file) {
  const { buf, mtimeMs } = await readFileSnapshot(file, limit);
  return { ...decodeBuffer(formatPath, buf), mtimeMs };
}

module.exports = {
  rtfToText, readTextAsync, readFileSnapshot,
  EIGHT_BIT, detectCyrillic, encode8, encodeLatin1,
  isModifiedOnDisk, isModifiedOnDiskAsync,
  replaceFile, replaceFileAsync, pathExists, writeAtomic,
  replaceFileIfUnchanged, replaceFileIfUnchangedAsync,
  RecoveryStore,
};

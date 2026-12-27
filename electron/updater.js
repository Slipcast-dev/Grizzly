// Update check against GitHub releases, shared by the main process and the tests (no Electron imports here).
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const REPOSITORY = 'Slipcast-dev/Grizzly';
const LATEST_URL = `https://api.github.com/repos/${REPOSITORY}/releases/latest`;
const ASSET_SUFFIX = '-portable.exe';

const normalize = (tag) => String(tag || '').trim().replace(/^v/i, '');

function parts(version) {
  return normalize(version).split('.').map((p) => parseInt(p, 10) || 0);
}

/** Numeric comparison of dotted versions: 1.10.0 is newer than 1.9.0, 1.2 equals 1.2.0. */
function isNewer(candidate, current) {
  const a = parts(candidate);
  const b = parts(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x !== y) return x > y;
  }
  return false;
}

/** Downloads only come from GitHub itself, over HTTPS. */
function isTrustedDownload(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && (u.hostname === 'github.com' || u.hostname.endsWith('.githubusercontent.com'));
  } catch { return false; }
}

/** Finds a 64-digit hex string on the line of the release notes that names the asset. */
function checksumInNotes(notes, assetName) {
  for (const line of String(notes || '').split(/\r?\n/)) {
    if (!line.includes(assetName)) continue;
    const m = /(?<![0-9a-fA-F])[0-9a-fA-F]{64}(?![0-9a-fA-F])/.exec(line);
    if (m) return m[0].toLowerCase();
  }
  return null;
}

/** Reads the `releases/latest` answer. Returns null when the release has no file for this app. */
function parseRelease(json, suffix = ASSET_SUFFIX) {
  if (!json || typeof json.tag_name !== 'string') throw new Error('unexpected release data');
  const notes = typeof json.body === 'string' ? json.body : '';
  for (const asset of Array.isArray(json.assets) ? json.assets : []) {
    if (typeof asset.name !== 'string' || !asset.name.endsWith(suffix)) continue;
    if (path.basename(asset.name) !== asset.name || !/^v?\d+\.\d+\.\d+$/i.test(json.tag_name)) continue;
    const expectedURL = `https://github.com/${REPOSITORY}/releases/download/${json.tag_name}/${encodeURIComponent(asset.name)}`;
    if (asset.browser_download_url !== expectedURL) continue;
    return {
      version: normalize(json.tag_name), notes, assetName: asset.name, assetURL: asset.browser_download_url,
      sha256: checksumInNotes(notes, asset.name),
    };
  }
  return null;
}

function assetSuffix(platform, appImage) {
  if (platform !== 'linux') return ASSET_SUFFIX;
  return appImage ? '.AppImage' : '.deb';
}

async function fetchLatest(currentVersion) {
  const res = await fetch(LATEST_URL, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': `Grizzly/${currentVersion}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  const suffix = assetSuffix(process.platform, process.env.APPIMAGE);
  return parseRelease(await res.json(), suffix);
}

const MAX_DOWNLOAD = 500 * 1024 * 1024;

/** Follows redirects by hand so that every hop stays on a trusted GitHub host. */
async function fetchTrusted(url, headers, signal) {
  for (let hop = 0; hop < 5; hop++) {
    if (!isTrustedDownload(url)) throw new Error('untrusted download address');
    const res = await fetch(url, { headers, redirect: 'manual', signal });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      const redirect = new URL(res.headers.get('location'), url).href;
      await res.body?.cancel();
      url = redirect;
      continue;
    }
    return res;
  }
  throw new Error('too many redirects');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** SHA-256 of a finished file, read in a stream. */
function hashFile(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    fs.createReadStream(file).on('data', (c) => hash.update(c)).on('error', reject).on('end', () => resolve(hash.digest('hex')));
  });
}

/**
 * Загружает артефакт с ограничением времени на попытку. Повторяет временные сбои, дописывая
 * только диапазон с подтверждённым смещением. При любой окончательной ошибке папка удаляется.
 */
async function download(release, currentVersion, onProgress, directory = os.tmpdir()) {
  if (!isTrustedDownload(release.assetURL)) throw new Error('untrusted download address');
  if (!/^[0-9a-f]{64}$/.test(release.sha256 || '')) throw Object.assign(new Error('no checksum published for this release'), { code: 'ENOCHECKSUM' });
  if (typeof release.assetName !== 'string' || !/^[a-zA-Z0-9_.-]+(?:-portable\.exe|\.AppImage|\.deb)$/.test(release.assetName)) {
    throw Object.assign(new Error('unexpected release filename'), { code: 'EASSET' });
  }
  await fs.promises.mkdir(directory, { recursive: true });
  const dir = await fs.promises.mkdtemp(path.join(directory, 'grizzly-update-'));
  const file = path.join(dir, release.assetName);
  let received = 0;
  let lastError;
  let verified = false;

  try {
    for (let attempt = 0; attempt < 5; attempt++) {
      if (attempt) await sleep(attempt * 1500);
      const controller = new AbortController();
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(120_000)]);
      try {
        const headers = { 'User-Agent': `Grizzly/${currentVersion}`, 'Accept-Encoding': 'identity' };
        if (received) headers.Range = `bytes=${received}-`;
        const res = await fetchTrusted(release.assetURL, headers, signal);
        if (!(res.status === 200 || res.status === 206) || !res.body) throw new Error(`download failed (${res.status})`);

        let total = Number(res.headers.get('content-length')) || 0;
        if (res.status === 200) received = 0;
        else {
          const range = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(res.headers.get('content-range') || '');
          if (!range || Number(range[1]) !== received || Number(range[2]) + 1 !== Number(range[3])) {
            throw new Error('unexpected download range');
          }
          total = Number(range[3]);
        }
        if (total > MAX_DOWNLOAD) throw Object.assign(new Error('download too large'), { code: 'ETOOLARGE' });

        const handle = await fs.promises.open(file, received ? 'a' : 'w', 0o600);
        try {
          for await (const chunk of res.body) {
            if (received + chunk.length > MAX_DOWNLOAD) throw Object.assign(new Error('download too large'), { code: 'ETOOLARGE' });
            await handle.writeFile(chunk);
            received += chunk.length;
            if (total) onProgress(Math.min(1, received / total));
          }
        } finally { await handle.close(); }

        if (total && received !== total) throw new Error('connection lost');
        if ((await hashFile(file)) !== release.sha256) throw Object.assign(new Error('checksum mismatch'), { code: 'ECHECKSUM' });
        verified = true;
        return file;
      } catch (err) {
        if (['ETOOLARGE', 'ENOSPC', 'ECHECKSUM', 'EACCES'].includes(err.code) || err.message === 'untrusted download address') throw err;
        lastError = err;
        try { received = (await fs.promises.stat(file)).size; } catch { received = 0; }
      } finally { controller.abort(); }
    }
    throw Object.assign(new Error(lastError?.message || 'download failed'), { code: 'ENETWORK' });
  } finally {
    if (!verified) await removeDownload(file);
  }
}

async function removeDownload(file) {
  try { await fs.promises.rm(path.dirname(file), { recursive: true, force: true }); }
  catch (err) { console.warn('Grizzly could not remove a temporary update:', err.code || err.name); }
}

// Сценарий запускается напрямую через PowerShell с отдельными параметрами, без cmd.exe.
const REPLACE_SCRIPT = String.raw`param([string]$Source, [string]$Target, [int]$AppPID)
$ErrorActionPreference = 'Stop'
$stage = Join-Path ([System.IO.Path]::GetDirectoryName($Target)) ('.grizzly-' + [guid]::NewGuid() + '.exe')
$backup = $stage + '.old'
$installed = $false
try {
    $running = Get-Process -Id $AppPID -ErrorAction SilentlyContinue
    if ($running -and -not $running.WaitForExit(90000)) { throw 'Grizzly did not exit.' }
    [System.IO.File]::Copy($Source, $stage)
    for ($attempt = 0; $attempt -lt 15; $attempt++) {
        try {
            [System.IO.File]::Replace($stage, $Target, $backup)
            $installed = $true
            break
        } catch [System.IO.IOException] {
            if ($attempt -eq 14) { throw }
            Start-Sleep -Seconds 1
        }
    }
    Start-Process -FilePath $Target
} catch {
    if ($installed -and [System.IO.File]::Exists($backup)) {
        [System.IO.File]::Replace($backup, $Target, $null)
        $installed = $false
    }
    if ([System.IO.File]::Exists($Target)) { Start-Process -FilePath $Target }
    if ([System.IO.File]::Exists($Source)) {
        Start-Process -FilePath explorer.exe -ArgumentList ('/select,"' + $Source + '"')
    }
    exit 1
} finally {
    Remove-Item -LiteralPath $stage -Force -ErrorAction SilentlyContinue
    if ($installed) { Remove-Item -LiteralPath $backup, $Source -Force -ErrorAction SilentlyContinue }
    $dir = Split-Path -LiteralPath $PSCommandPath
    if ($installed) { Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue }
    else { Remove-Item -LiteralPath $PSCommandPath -Force -ErrorAction SilentlyContinue }
}
`;

module.exports = {
  REPOSITORY, ASSET_SUFFIX, normalize, isNewer, isTrustedDownload, checksumInNotes,
  parseRelease, assetSuffix, fetchLatest, download, removeDownload, REPLACE_SCRIPT,
};

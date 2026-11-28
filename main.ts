// ────────────────────────────────────────────────────────────────────────────────────────────────
//  CORELIGHT  ·  eight sky-cores, one beacon, one gravity switch
// ────────────────────────────────────────────────────────────────────────────────────────────────
//
// A first-person voxel sandbox in the last light of a day. Five islands float over an endless drop and
// eight glowing cores hang from their undersides. Mine a core, carry it to the beacon, click it into a
// socket; eight sockets light the obelisk and send a beam out of the sky. F reverses the pull: every
// block that no brace holds onto lets go the new way, which is both how you get under an island and how
// you lose the stair you forgot to cap.
//
// WASD move · SPACE jump · F flip gravity · left click mine · right click place · 1-5 pick a block ·
// R restart · M sound. Every shot in screenshots/ is a real render of these rules, not a mockup.
//
// This file is the hand-in, nothing else:
//   1. copy game/ and screenshots/ into $MAKEFUN_OUTPUT_DIR and write dossier.json beside them;
//   2. `--self-check` proves that output is complete and inside the scorer's caps.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//   node main.ts --self-check
//
// Play it locally with `node serve.ts` and open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps (gate.json): the limits a hand-in has to stay inside.
const IMAGE_MAX_BYTES = 262144;
const SHOT_WIDTH = 1280;
const SHOT_HEIGHT = 800;
const SHOT_NAMES = ['1-cover.jpg', '2-twist.jpg', '3-win.jpg', '4-lost.jpg'];
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: IMAGE_MAX_BYTES },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

type ImageHeader = { width: number; height: number; kind: 'jpeg' | 'png' };
type TreeFile = { rel: string; size: number };

/** Read a PNG's IHDR or the first JPEG frame header by hand: no image library, no dependency. */
function imageHeader(bytes: Buffer): ImageHeader | null {
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    const width = bytes.readUInt32BE(16);
    const height = bytes.readUInt32BE(20);
    return width > 0 && height > 0 ? { width, height, kind: 'png' } : null;
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2;
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) { i += 1; continue; }
      const marker = bytes[i + 1];
      if (marker === 0xff) { i += 1; continue; }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
      if (marker === 0xd9 || marker === 0xda) break;
      const length = bytes.readUInt16BE(i + 2);
      if (length < 2) break;
      // SOF0..SOF15, except DHT (C4), JPG (C8) and DAC (CC).
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        const height = bytes.readUInt16BE(i + 5);
        const width = bytes.readUInt16BE(i + 7);
        return width > 0 && height > 0 ? { width, height, kind: 'jpeg' } : null;
      }
      i += 2 + length;
    }
  }
  return null;
}

const wholeJpeg = (bytes: Buffer): boolean =>
  bytes.length > 4 && bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9;

/** Every file under `dir`, as repo-relative POSIX paths with their sizes: what "game/ is complete" compares. */
function tree(dir: string, base = dir): TreeFile[] {
  const files: TreeFile[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...tree(full, base));
    else if (entry.isFile()) files.push({ rel: relative(base, full).split(sep).join('/'), size: statSync(full).size });
  }
  return files;
}

/**
 * The local gate, run before every hand-in: dossier.json exists and holds four images, each screenshot is a
 * whole 1280x800 JPEG under 256 KiB, and out/game/ carries every file game/ has, at the same size.
 */
function selfCheck(): boolean {
  const root = process.env.MAKEFUN_OUTPUT_DIR ?? join(here, 'out');
  const notes: string[] = [];
  let ok = true;
  const fail = (line: string): void => { notes.push('FAIL ' + line); ok = false; };

  // 1. dossier.json: the packaged text plus the four images the judge's sheet is built from.
  const dossierPath = join(root, 'dossier.json');
  if (!existsSync(dossierPath)) {
    fail('out/dossier.json is missing — run: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts');
  } else {
    const bytes = statSync(dossierPath).size;
    try {
      const doc = JSON.parse(readFileSync(dossierPath, 'utf8'));
      const images = Array.isArray(doc.images) ? doc.images.length : -1;
      const textBytes = typeof doc.text === 'string' ? Buffer.byteLength(doc.text, 'utf8') : 0;
      if (doc.schema !== 'makefun/dossier/v1') fail('dossier.json schema is not makefun/dossier/v1');
      if (images !== 4) fail('dossier.json holds ' + images + ' images, expected 4');
      if (textBytes < 2000) fail('dossier.json text is ' + textBytes + ' bytes, expected the source outline');
      if (textBytes > CAPS.text_max_bytes) fail('dossier.json text is ' + textBytes + ' bytes, over the text cap');
      if (bytes > 4 * 1024 * 1024) fail('dossier.json is ' + bytes + ' bytes, over the 4 MiB cap');
      if (doc.schema === 'makefun/dossier/v1' && images === 4) {
        notes.push('OK   dossier.json  ' + bytes + ' bytes, ' + images + ' images, ' + textBytes + ' text bytes');
      }
    } catch (err) {
      fail('dossier.json does not parse (' + (err as Error).message + ')');
    }
  }

  // 2. screenshots/: exactly the four staged frames, each a whole 1280x800 JPEG inside 256 KiB.
  const shotsDir = join(root, 'screenshots');
  if (!existsSync(shotsDir)) {
    fail('out/screenshots/ is missing');
  } else {
    const names = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
    if (names.length !== 4) fail('out/screenshots/ holds ' + names.length + ' files, expected 4');
    for (const name of SHOT_NAMES) {
      if (!names.includes(name)) fail('out/screenshots/' + name + ' is missing');
    }
    for (const name of names) {
      const bytes = readFileSync(join(shotsDir, name));
      const header = imageHeader(bytes);
      const dims = header ? header.width + 'x' + header.height : 'unreadable';
      const good = header !== null
        && header.kind === 'jpeg'
        && header.width === SHOT_WIDTH
        && header.height === SHOT_HEIGHT
        && bytes.length <= IMAGE_MAX_BYTES
        && wholeJpeg(bytes);
      if (!good) fail('screenshots/' + name + ' is ' + dims + ', ' + bytes.length + ' bytes (want 1280x800 JPEG <= 262144)');
      else notes.push('OK   screenshots/' + name + '  ' + dims + '  ' + bytes.length + ' bytes');
    }
  }

  // 3. game/: the playable copy has to be the whole of game/, file for file, and inside the bulk caps.
  const srcGame = join(here, 'game');
  const outGame = join(root, 'game');
  if (!existsSync(join(outGame, 'index.html'))) {
    fail('out/game/index.html is missing — the playable copy did not land');
  } else if (!existsSync(srcGame)) {
    fail('game/ is missing in this checkout');
  } else {
    const want = tree(srcGame);
    let files = 0;
    let bytes = 0;
    let missing = 0;
    for (const file of want) {
      const copy = join(outGame, file.rel);
      files += 1;
      bytes += file.size;
      if (!existsSync(copy)) { fail('out/game/' + file.rel + ' is missing'); missing += 1; continue; }
      if (statSync(copy).size !== file.size) fail('out/game/' + file.rel + ' differs from game/' + file.rel);
    }
    if (files > CAPS.game_max_files) fail('game/ holds ' + files + ' files, over the ' + CAPS.game_max_files + ' cap');
    if (bytes > CAPS.game_max_bytes) fail('game/ is ' + bytes + ' bytes, over the 48 MiB cap');
    if (files === 0) fail('game/ holds no files');
    if (missing === 0 && files > 0) notes.push('OK   game/  ' + files + ' files, ' + bytes + ' bytes, copied whole');
  }

  for (const line of notes) console.log('self-check: ' + line);
  console.log(
    'self-check: ' + (ok ? 'PASS' : 'FAIL')
    + ' (dossier.json + 4 staged 1280x800 JPEG renders under 256 KiB + a complete out/game/)',
  );
  return ok;
}

if (process.argv.slice(2).includes('--self-check')) {
  process.exit(selfCheck() ? 0 : 1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

try {
  const dossier = buildDossier(out, CAPS);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log('main.ts: wrote ' + join(out, 'dossier.json') + ' (' + dossier.length + ' bytes)');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('main.ts: no dossier.json written: ' + err.message);
  process.exitCode = 1;
}

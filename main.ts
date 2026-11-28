// ────────────────────────────────────────────────────────────────────────────────────────────────
//  CORELIGHT  ·  eight glowing cores, one beacon, one sky that pulls whichever way you say
// ────────────────────────────────────────────────────────────────────────────────────────────────
//
// A first-person voxel sandbox in the last hour of a day. Five islands drift over a void and eight cyan
// cores hang under their rock. Mine a core, click it into one of the beacon's eight sockets; the eighth
// lights the obelisk and sends a beam out of the sky. F reverses the pull: every block a brace does not
// reach lets go the new way, so a flip is both how you reach an island's underside and how you lose the
// tower you built without bracing it.
//
// WASD move · SPACE jump · F flip gravity · left click mine · right click place · 1-5 pick a block ·
// R restart · M sound.  Every frame in screenshots/ is a real render of these rules.
//
// This file is the hand-in:
//   1. copy game/ and screenshots/ into $MAKEFUN_OUTPUT_DIR and write dossier.json beside them;
//   2. --self-check proves that output is complete and inside the scorer's caps.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//   node main.ts --self-check
//
// Play locally with `node serve.ts --port 8080`, then open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's limits: what a hand-in may weigh.
const SHOT_BYTES = 262144;
const SHOT_WIDTH = 1280;
const SHOT_HEIGHT = 800;
const SHOT_NAMES = ['1-cover.jpg', '2-twist.jpg', '3-win.jpg', '4-lost.jpg'];
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: SHOT_BYTES },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

type Frame = { width: number; height: number; kind: 'jpeg' | 'png' };

/** Read a PNG's IHDR or the first JPEG SOF marker without any image library. */
function frameOf(bytes: Buffer): Frame | null {
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    const width = bytes.readUInt32BE(16);
    const height = bytes.readUInt32BE(20);
    return width > 0 && height > 0 ? { width, height, kind: 'png' } : null;
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2;
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) {
        i += 1;
        continue;
      }
      const marker = bytes[i + 1];
      if (marker === 0xff) {
        i += 1;
        continue;
      }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        i += 2;
        continue;
      }
      if (marker === 0xd9 || marker === 0xda) break;
      const length = bytes.readUInt16BE(i + 2);
      if (length < 2) break;
      const isStartOfFrame = marker >= 0xc0 && marker <= 0xcf
        && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isStartOfFrame) {
        const height = bytes.readUInt16BE(i + 5);
        const width = bytes.readUInt16BE(i + 7);
        return width > 0 && height > 0 ? { width, height, kind: 'jpeg' } : null;
      }
      i += 2 + length;
    }
  }
  return null;
}

const hasEndMarker = (bytes: Buffer) => bytes.length > 4
  && bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9;

/** Every file under a directory, with its repo-relative path and size. */
function walk(dir: string, base = dir, found: Array<{ rel: string; size: number }> = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, found);
    else if (entry.isFile()) found.push({ rel: relative(base, full).split(sep).join('/'), size: statSync(full).size });
  }
  return found;
}

/** The local gate: dossier present with four images, four whole 1280x800 JPEGs under the cap, game/ copied whole. */
function selfCheck(): boolean {
  const root = process.env.MAKEFUN_OUTPUT_DIR ?? join(here, 'out');
  const notes: string[] = [];
  let ok = true;
  const fail = (line: string): void => {
    notes.push('FAIL ' + line);
    ok = false;
  };

  const dossierPath = join(root, 'dossier.json');
  if (!existsSync(dossierPath)) {
    fail('out/dossier.json is missing — run: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts');
  } else {
    const size = statSync(dossierPath).size;
    try {
      const doc = JSON.parse(readFileSync(dossierPath, 'utf8'));
      const images = Array.isArray(doc.images) ? doc.images.length : -1;
      const textBytes = typeof doc.text === 'string' ? Buffer.byteLength(doc.text, 'utf8') : 0;
      if (doc.schema !== 'makefun/dossier/v1') fail('dossier.json schema is not makefun/dossier/v1');
      if (images !== 4) fail(`dossier.json holds ${images} images, expected 4`);
      if (textBytes < 2000) fail(`dossier.json text is ${textBytes} bytes, expected the source outline`);
      if (textBytes > CAPS.text_max_bytes) fail(`dossier.json text is ${textBytes} bytes, over the text cap`);
      if (size > 4 * 1024 * 1024) fail(`dossier.json is ${size} bytes, over the 4 MiB cap`);
      if (doc.schema === 'makefun/dossier/v1' && images === 4) {
        notes.push(`OK   dossier.json  ${size} bytes, ${images} images, ${textBytes} text bytes`);
      }
    } catch (error) {
      fail(`dossier.json does not parse (${(error as Error).message})`);
    }
  }

  const shotsDir = join(root, 'screenshots');
  if (!existsSync(shotsDir)) {
    fail('out/screenshots/ is missing');
  } else {
    const names = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
    if (names.length !== 4) fail(`out/screenshots/ holds ${names.length} files, expected 4`);
    for (const name of SHOT_NAMES) if (!names.includes(name)) fail(`out/screenshots/${name} is missing`);
    for (const name of names) {
      const bytes = readFileSync(join(shotsDir, name));
      const frame = frameOf(bytes);
      const dims = frame ? `${frame.width}x${frame.height}` : 'unreadable';
      const good = frame !== null && frame.kind === 'jpeg'
        && frame.width === SHOT_WIDTH && frame.height === SHOT_HEIGHT
        && bytes.length <= SHOT_BYTES && hasEndMarker(bytes);
      if (!good) fail(`screenshots/${name} is ${dims}, ${bytes.length} bytes (want 1280x800 JPEG <= ${SHOT_BYTES})`);
      else notes.push(`OK   screenshots/${name}  ${dims}  ${bytes.length} bytes`);
    }
  }

  const source = join(here, 'game');
  const copied = join(root, 'game');
  if (!existsSync(join(copied, 'index.html'))) {
    fail('out/game/index.html is missing — the playable copy did not land');
  } else if (!existsSync(source)) {
    fail('game/ is missing in this checkout');
  } else {
    const wanted = walk(source);
    let missing = 0;
    let bytes = 0;
    for (const file of wanted) {
      bytes += file.size;
      const copy = join(copied, file.rel);
      if (!existsSync(copy)) {
        fail(`out/game/${file.rel} is missing`);
        missing += 1;
      } else if (statSync(copy).size !== file.size) {
        fail(`out/game/${file.rel} differs from game/${file.rel}`);
      }
    }
    if (wanted.length > CAPS.game_max_files) fail(`game/ holds ${wanted.length} files, over the cap`);
    if (bytes > CAPS.game_max_bytes) fail(`game/ is ${bytes} bytes, over the 48 MiB cap`);
    if (missing === 0) notes.push(`OK   game/  ${wanted.length} files, ${bytes} bytes, copied whole`);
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

// The hand-in itself: a clean copy of the game and the staged frames, then the dossier that describes them.
rmSync(join(outputDir, 'game'), { recursive: true, force: true });
rmSync(join(outputDir, 'screenshots'), { recursive: true, force: true });
mkdirSync(outputDir, { recursive: true });
cpSync(join(here, 'game'), join(outputDir, 'game'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(outputDir, CAPS);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`main.ts: wrote ${join(outputDir, 'dossier.json')} (${dossier.length} bytes)`);
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error('main.ts: no dossier.json written: ' + error.message);
  process.exitCode = 1;
}

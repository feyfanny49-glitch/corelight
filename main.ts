// CORELIGHT — the hand-in entrypoint for make-minecraft-01.
// A first-person voxel sky sandbox: mine eight glowing cores from the undersides of floating dusk islands,
// set them in the beacon's eight sockets to light the sky, and press F to flip gravity — every unbraced
// block lets go the new way. WASD move, SPACE jump, F flip, left click mine, right click place, R restart.
// Run `node main.ts` to package game/ and screenshots/ into $MAKEFUN_OUTPUT_DIR and write dossier.json;
// run `node main.ts --self-check` to verify out/dossier.json and out/screenshots/ are inside every cap.
//
// Serve the game locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps (gate.json): these are the limits a hand-in must stay inside.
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

/** The local check: dossier exists and holds four images, and each render is a whole 1280x800 JPEG under 256 KiB. */
function selfCheck(): boolean {
  const root = process.env.MAKEFUN_OUTPUT_DIR ?? join(here, 'out');
  const notes: string[] = [];
  let ok = true;
  const fail = (line: string): void => { notes.push('FAIL ' + line); ok = false; };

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
      if (bytes > 4 * 1024 * 1024) fail('dossier.json is ' + bytes + ' bytes, over the 4 MiB cap');
      if (doc.schema === 'makefun/dossier/v1' && images === 4) {
        notes.push('OK   dossier.json  ' + bytes + ' bytes, ' + images + ' images, ' + textBytes + ' text bytes');
      }
    } catch (err) {
      fail('dossier.json does not parse (' + (err as Error).message + ')');
    }
  }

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
      const path = join(shotsDir, name);
      const bytes = readFileSync(path);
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

  const gameIndex = join(root, 'game', 'index.html');
  if (!existsSync(gameIndex)) fail('out/game/index.html is missing');
  else notes.push('OK   game/index.html  ' + statSync(gameIndex).size + ' bytes');

  for (const line of notes) console.log('self-check: ' + line);
  console.log(
    'self-check: ' + (ok ? 'PASS' : 'FAIL')
    + ' (dossier.json + 4 staged 1280x800 JPEG renders under 256 KiB, game/ copied beside them)',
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

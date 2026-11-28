// CORELIGHT — the hand-in entrypoint.
// This file packages the finished game in game/ and the four real renders in screenshots/ into the
// dossier the judge reads, and it owns a small --self-check mode that verifies the screenshots before
// a hand-in: count, byte cap, image headers, dimensions and extension. The game itself is static
// files; the dossier build at the bottom is the kit's, unchanged.
//
// A working make-minecraft-01 entry (Node 22, standard library only): the game is this directory's
// game/ folder, plain static files a desktop browser loads offline (game/index.html and its ES
// modules, no library and no network request), and the program hands it in. It copies game/ and
// screenshots/ from beside this file to /output and writes /output/dossier.json, the summary the
// judge reads, with the vendored make.fun library. A starting point, not a winner: Pocket Quarry, a
// plain 2D canvas block sandbox: dig down through the ground, place blocks and bring up six gems, with
// one plain twist (sand falls when nothing holds it up), a title screen, a gem count and a clock, lava
// to lose in and a restart, flat colours and no sound. Build your own voxel sandbox with a twist (2D or
// 3D, any library you vendor under game/, or none), put your 3 or 4 PNG or JPEG screenshots
// in screenshots/ (the first by name is the cover) and run it.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//   node main.ts --self-check

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for one screenshot, checked here before the hand-in.
const IMAGE_MAX_BYTES = 262144;
const LONG_SIDE_MAX = 1280;
const SHORT_SIDE_MIN = 480;

type ImageHeader = { width: number; height: number; kind: 'jpeg' | 'png' };

/** Read a PNG or JPEG header by hand: the PNG IHDR, or the first JPEG SOF frame. */
function readImageHeader(bytes: Buffer): ImageHeader | null {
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
      // SOF0..SOF15 except DHT (C4), JPG (C8) and DAC (CC).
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

/** A whole PNG ends with an empty IEND chunk (length 0, "IEND", CRC ae426082). */
function isWholePng(bytes: Buffer): boolean {
  if (bytes.length < 12) return false;
  const tail = bytes.subarray(bytes.length - 12);
  return tail.readUInt32BE(0) === 0 && tail.toString('ascii', 4, 8) === 'IEND' && tail.readUInt32BE(8) === 0xae426082;
}

function isWholeJpeg(bytes: Buffer): boolean {
  return bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8
    && bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9;
}

/** Verify screenshots/: 3 or 4 whole images, within the byte and dimension caps, extension matching. */
function selfCheck(): boolean {
  const dir = join(here, 'screenshots');
  if (!existsSync(dir)) {
    console.log('self-check: FAIL (no screenshots/ directory beside main.ts)');
    return false;
  }
  const names = readdirSync(dir).sort();
  const countOk = names.length >= 3 && names.length <= 4;
  if (!countOk) console.log(`self-check: FAIL (found ${names.length} files; need 3 or 4 images)`);

  let passed = 0;
  for (const name of names) {
    const bytes = readFileSync(join(dir, name));
    const header = readImageHeader(bytes);
    const lower = name.toLowerCase();
    const expected = lower.endsWith('.png') ? 'png' : lower.endsWith('.jpg') || lower.endsWith('.jpeg') ? 'jpeg' : null;
    const sizeOk = bytes.length <= IMAGE_MAX_BYTES;
    const dimsOk = header
      ? Math.max(header.width, header.height) <= LONG_SIDE_MAX && Math.min(header.width, header.height) >= SHORT_SIDE_MIN
      : false;
    const kindOk = header !== null && expected === header.kind;
    const wholeOk = header !== null && (header.kind === 'png' ? isWholePng(bytes) : isWholeJpeg(bytes));
    const good = header !== null && sizeOk && dimsOk && kindOk && wholeOk;
    if (good) passed += 1;
    const dims = header ? `${header.width}x${header.height}` : 'unreadable';
    const kind = header ? header.kind.toUpperCase() : 'unknown';
    const flags = [
      sizeOk ? 'bytes ok' : `over ${IMAGE_MAX_BYTES}`,
      dimsOk ? 'dims ok' : `dims need long<=${LONG_SIDE_MAX}, short>=${SHORT_SIDE_MIN}`,
      kindOk ? 'extension ok' : 'extension mismatch',
      wholeOk ? 'whole' : 'truncated header or tail',
    ];
    console.log(`${good ? 'OK  ' : 'FAIL'} ${name.padEnd(16)} ${dims.padEnd(10)} ${kind.padEnd(4)} ${String(bytes.length).padStart(7)} bytes  ${flags.join(', ')}`);
  }

  const all = countOk && passed === names.length;
  console.log(
    `self-check: ${all ? 'PASS' : 'FAIL'} (${passed}/${names.length} images; 3-4 images, each <=262144 bytes, `
    + `long side <=1280, short side >=480, whole JPEG/PNG matching its extension)`,
  );
  return all;
}

const args = process.argv.slice(2);
if (args.includes('--self-check')) {
  process.exit(selfCheck() ? 0 : 1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files, in all, or a path under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);

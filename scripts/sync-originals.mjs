#!/usr/bin/env node
/**
 * Syncs media from ./originals into ./public/images.
 *
 * Workflow:
 *   1. Put full-resolution photos in originals/<category>/ (e.g. originals/Weihnachten/foo.jpg)
 *   2. Double-click originals/Bilder-aktualisieren.cmd (or run `npm run images:sync`)
 *   3. Optimized WebP files appear in public/images/<category>/foo.webp
 *
 * Images are converted to WebP (max 1920 px, EXIF rotation applied), videos
 * (mp4/webm/ogg/mov) are copied unchanged. Originals are never modified.
 * Only files whose original is newer than the target are rewritten, so the
 * script is fast to re-run. Nothing is ever deleted from public/images.
 *
 * Usage:
 *   node scripts/sync-originals.mjs [--dry-run] [--force] [--max=1920] [--quality=82]
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const originalsRoot = path.join(projectRoot, 'originals');
const publicRoot = path.join(projectRoot, 'public', 'images');

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const force = args.includes('--force');
const maxSize = readNumberArg('--max', 1920);
const quality = readNumberArg('--quality', 82);

const imageExtensions = /\.(jpe?g|png|webp|avif)$/i;
const videoExtensions = /\.(mp4|webm|ogg|mov)$/i;

function readNumberArg(name, fallback) {
  const raw = args.find((arg) => arg.startsWith(`${name}=`));
  if (!raw) return fallback;
  const value = Number(raw.slice(name.length + 1));
  if (!Number.isFinite(value) || value <= 0) {
    console.error(`Invalid ${name} value: ${raw}`);
    process.exit(1);
  }
  return value;
}

function human(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function walk(dir) {
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(full)));
    else if (entry.isFile()) files.push(full);
  }
  return files;
}

async function writeAtomic(target, data) {
  const temp = `${target}.tmp-${process.pid}`;
  await fsp.writeFile(temp, data);
  await fsp.rename(temp, target);
}

async function copyAtomic(source, target) {
  const temp = `${target}.tmp-${process.pid}`;
  await fsp.copyFile(source, temp);
  await fsp.rename(temp, target);
}

async function isUpToDate(source, target) {
  if (force) return false;
  try {
    const [sourceStat, targetStat] = await Promise.all([fsp.stat(source), fsp.stat(target)]);
    return targetStat.mtimeMs >= sourceStat.mtimeMs;
  } catch {
    return false;
  }
}

if (!fs.existsSync(originalsRoot)) {
  console.error(`Missing folder: ${path.relative(projectRoot, originalsRoot)}\\`);
  process.exit(1);
}

const files = (await walk(originalsRoot)).sort((a, b) =>
  a.localeCompare(b, undefined, { numeric: true }),
);

let converted = 0;
let copied = 0;
let unchanged = 0;
let failed = 0;
const claimedTargets = new Map();

for (const file of files) {
  const rel = path.relative(originalsRoot, file);
  const isImage = imageExtensions.test(file);
  const isVideo = videoExtensions.test(file);
  if (!isImage && !isVideo) continue;

  const targetRel = isImage
    ? `${rel.slice(0, rel.length - path.extname(rel).length)}.webp`
    : rel;
  const target = path.join(publicRoot, targetRel);

  const claimedBy = claimedTargets.get(target);
  if (claimedBy) {
    console.warn(`warn  ${rel}  (target already produced by ${claimedBy})`);
    failed += 1;
    continue;
  }
  claimedTargets.set(target, rel);

  try {
    if (await isUpToDate(file, target)) {
      unchanged += 1;
      continue;
    }

    const before = (await fsp.stat(file)).size;

    if (isVideo) {
      if (dryRun) {
        console.log(`plan  ${rel} -> ${targetRel}  copy ${human(before)}`);
        copied += 1;
        continue;
      }
      await fsp.mkdir(path.dirname(target), { recursive: true });
      await copyAtomic(file, target);
      copied += 1;
      console.log(`copy  ${rel} -> ${targetRel}  ${human(before)}`);
      continue;
    }

    const input = await fsp.readFile(file);
    const meta = await sharp(input).metadata();
    const alreadyWebp =
      path.extname(file).toLowerCase() === '.webp' &&
      (meta.width ?? 0) <= maxSize &&
      (meta.height ?? 0) <= maxSize;

    if (alreadyWebp) {
      if (dryRun) {
        console.log(`plan  ${rel} -> ${targetRel}  copy ${human(before)}`);
        copied += 1;
        continue;
      }
      await fsp.mkdir(path.dirname(target), { recursive: true });
      await copyAtomic(file, target);
      copied += 1;
      console.log(`copy  ${rel} -> ${targetRel}  ${human(before)} (already webp)`);
      continue;
    }

    const buffer = await sharp(input)
      .rotate()
      .resize({ width: maxSize, height: maxSize, fit: 'inside', withoutEnlargement: true })
      .webp({ quality, effort: 5 })
      .toBuffer();
    const outMeta = await sharp(buffer).metadata();
    const dimensions = `${meta.width}x${meta.height} -> ${outMeta.width}x${outMeta.height}`;

    if (dryRun) {
      console.log(
        `plan  ${rel} -> ${targetRel}  ${human(before)} -> ${human(buffer.length)} (${dimensions})`,
      );
      converted += 1;
      continue;
    }

    await fsp.mkdir(path.dirname(target), { recursive: true });
    await writeAtomic(target, buffer);
    converted += 1;
    console.log(
      `webp  ${rel} -> ${targetRel}  ${human(before)} -> ${human(buffer.length)} (${dimensions})`,
    );
  } catch (error) {
    failed += 1;
    console.error(`FAIL  ${rel}: ${error.message}`);
  }
}

console.log('');
console.log(
  `${dryRun ? 'Dry run: ' : ''}${converted} converted, ${copied} copied, ${unchanged} unchanged, ${failed} failed.`,
);
if (!dryRun && (converted > 0 || copied > 0)) {
  console.log(`Target: ${path.relative(projectRoot, publicRoot)}\\`);
  console.log('Commit the new files under public/images and deploy.');
}
if (failed > 0) process.exitCode = 1;

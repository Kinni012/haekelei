#!/usr/bin/env node
/**
 * Converts all raster images under `public/images` to optimized WebP.
 *
 * - Originals are moved (not deleted) to `originals/<same relative path>`.
 *   That folder lives outside `public/` and is gitignored, so it is never
 *   deployed, but the full-resolution photos stay in the project.
 * - Images are scaled down to fit within `--max` pixels (default 1920),
 *   never upscaled, and EXIF rotation is baked in.
 * - Already-optimized WebP files are skipped, so the script is safe to re-run.
 *
 * Usage:
 *   node scripts/convert-images.mjs              # convert everything
 *   node scripts/convert-images.mjs --dry-run    # only show what would happen
 *   node scripts/convert-images.mjs --force      # re-encode even if already small
 *   node scripts/convert-images.mjs --max=1600 --quality=80
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imagesRoot = path.join(projectRoot, 'public', 'images');
const originalsRoot = path.join(projectRoot, 'originals');

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const force = args.includes('--force');
const maxSize = readNumberArg('--max', 1920);
const quality = readNumberArg('--quality', 82);

// GIF is excluded on purpose: converting it to WebP would drop the animation.
const convertible = /\.(jpe?g|png|webp|avif)$/i;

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
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(full)));
    else if (entry.isFile()) files.push(full);
  }
  return files;
}

const files = (await walk(imagesRoot))
  .filter((file) => convertible.test(file))
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

let converted = 0;
let skipped = 0;
let failed = 0;
let beforeBytes = 0;
let afterBytes = 0;

for (const file of files) {
  const rel = path.relative(imagesRoot, file);
  const ext = path.extname(file).toLowerCase();
  const isWebp = ext === '.webp';
  const target = isWebp ? file : `${file.slice(0, -path.extname(file).length)}.webp`;

  try {
    // Read into a buffer first: on Windows libvips keeps a lock on files it
    // opened, which blocks overwriting a WebP in place further down.
    const input = await fsp.readFile(file);
    const meta = await sharp(input).metadata();
    const oversized = (meta.width ?? 0) > maxSize || (meta.height ?? 0) > maxSize;

    if (isWebp && !oversized && !force) {
      skipped += 1;
      console.log(`skip  ${rel}  (already max ${Math.max(meta.width ?? 0, meta.height ?? 0)}px)`);
      continue;
    }

    if (target !== file && fs.existsSync(target) && !force) {
      skipped += 1;
      console.warn(`skip  ${rel}  (target ${path.basename(target)} already exists)`);
      continue;
    }

    const buffer = await sharp(input)
      .rotate()
      .resize({ width: maxSize, height: maxSize, fit: 'inside', withoutEnlargement: true })
      .webp({ quality, effort: 5 })
      .toBuffer();

    const outMeta = await sharp(buffer).metadata();
    const before = (await fsp.stat(file)).size;
    const dimensions = `${meta.width}x${meta.height} -> ${outMeta.width}x${outMeta.height}`;

    if (dryRun) {
      console.log(`plan  ${rel} -> ${path.basename(target)}  ${human(before)} -> ${human(buffer.length)}  (${dimensions})`);
      converted += 1;
      beforeBytes += before;
      afterBytes += buffer.length;
      continue;
    }

    // Archive the untouched original once; never overwrite an existing archive.
    const originalPath = path.join(originalsRoot, rel);
    await fsp.mkdir(path.dirname(originalPath), { recursive: true });
    if (!fs.existsSync(originalPath)) {
      await fsp.copyFile(file, originalPath);
    }

    // Write via a temp file so an interrupted run never leaves a truncated image.
    const tempTarget = `${target}.tmp-${process.pid}`;
    await fsp.writeFile(tempTarget, buffer);
    await fsp.rename(tempTarget, target);
    if (target !== file) await fsp.unlink(file);

    converted += 1;
    beforeBytes += before;
    afterBytes += buffer.length;
    console.log(`ok    ${rel} -> ${path.basename(target)}  ${human(before)} -> ${human(buffer.length)}  (${dimensions})`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL  ${rel}: ${error.message}`);
  }
}

console.log('');
console.log(
  `${dryRun ? 'Dry run: ' : ''}${converted} converted, ${skipped} skipped, ${failed} failed.`,
);
if (!dryRun && converted > 0) {
  console.log(`Size: ${human(beforeBytes)} -> ${human(afterBytes)}`);
  console.log(`Originals kept in: ${path.relative(projectRoot, originalsRoot)}\\`);
  console.log('Run a build to refresh dist/: node ./node_modules/astro/astro.js build');
}

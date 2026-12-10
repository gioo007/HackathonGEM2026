#!/usr/bin/env node
/**
 * Build-time 360° panorama manifest & asset pipeline.
 * Reads input folder strictly from panorama.config.ts — zero hardcoded filenames.
 * Wired to prebuild, predev, and `npm run panoramas`.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, '..');

// Parse panorama.config.ts cleanly without extra runtime transpilers
async function loadConfig() {
  const configText = await fs.readFile(path.join(WEB_ROOT, 'panorama.config.ts'), 'utf8');
  const str = (key) => {
    const m = configText.match(new RegExp(`${key}:\\s*['"]([^'"]+)['"]`));
    if (!m) throw new Error(`Missing ${key} in panorama.config.ts`);
    return m[1];
  };
  const num = (key) => {
    const m = configText.match(new RegExp(`${key}:\\s*([0-9.]+)`));
    if (!m) throw new Error(`Missing ${key} in panorama.config.ts`);
    return Number(m[1]);
  };
  return {
    inputDir: str('inputDir'),
    publicOutputDir: str('publicOutputDir'),
    thumbOutputDir: str('thumbOutputDir'),
    manifestPath: str('manifestPath'),
    reportPath: str('reportPath'),
    ratioMin: num('ratioMin'),
    ratioMax: num('ratioMax'),
    maxWidth: num('maxWidth'),
    thumbWidth: num('thumbWidth'),
    thumbHeight: num('thumbHeight'),
    thumbQuality: num('thumbQuality'),
  };
}

/**
 * Derive normalized slug from arbitrary filename (supports camelCase, spaces, underscores, numerals).
 */
function slugifyFilename(filename) {
  const stem = path.basename(filename, path.extname(filename));
  return stem
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}

function titleCaseFromSlug(slug) {
  const roman = new Set(['ii', 'iii', 'iv', 'vi', 'vii', 'viii']);
  return slug
    .split('-')
    .filter(Boolean)
    .map((word) => {
      if (roman.has(word)) return word.toUpperCase();
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function tokenize(text) {
  const stopWords = new Set(['the', 'of', 'and', 'in', 'at', 'to', 'a', 'an', 'area', 'gallery', 'galleries', 'official', 'gem']);
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stopWords.has(w))
    .map((w) => (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w));
}

function polygonCentroid(polygon) {
  let sx = 0;
  let sy = 0;
  for (const pt of polygon) {
    sx += pt[0];
    sy += pt[1];
  }
  const n = polygon.length || 1;
  return [Number((sx / n).toFixed(4)), Number((sy / n).toFixed(4))];
}

/**
 * Load gallery polygons, titles, artifacts, landmarks, and facilities from existing app data files
 * so coordinates and area names stay 100% single-sourced.
 */
async function loadMuseumGeography() {
  const floorplanText = await fs.readFile(path.join(WEB_ROOT, 'src/data/floorplan.ts'), 'utf8');
  const seedText = await fs.readFile(path.join(WEB_ROOT, 'src/data/seed.ts'), 'utf8');

  // 1. Parse OFFICIAL_GEM_ZONES & GALLERY_POLYGONS from official 580x420 GEM brochure plan
  const MAP_W = 580;
  const MAP_H = 420;
  const zoneById = {};
  const zoneBlocks = floorplanText.split(/zone\(\{/).slice(1);
  for (const block of zoneBlocks) {
    const idM = block.match(/id:\s*'([^']+)'/);
    const lxM = block.match(/labelX:\s*([0-9.]+)/);
    const lyM = block.match(/labelY:\s*([0-9.]+)/);
    if (!idM || !lxM || !lyM) continue;
    zoneById[idM[1]] = [
      Number((Number(lxM[1]) / MAP_W).toFixed(4)),
      Number((Number(lyM[1]) / MAP_H).toFixed(4)),
    ];
  }

  const galleryGeo = {};
  const galGeoRegex = /'([^']+)':\s*zoneGeo\('([^']+)',\s*(\d)\)/g;
  for (const m of floorplanText.matchAll(galGeoRegex)) {
    const galleryId = m[1];
    const zoneId = m[2];
    const floor = Number(m[3]);
    if (zoneById[zoneId]) {
      galleryGeo[galleryId] = {
        floor,
        centroid: zoneById[zoneId],
      };
    }
  }

  // 2. Parse FLOOR_META landmarks (e.g. Main Entrance)
  const landmarks = [];
  const floorBlocks = floorplanText.split(/\n\s+(?=[012]:\s*\{)/);
  for (const block of floorBlocks) {
    const floorMatch = block.match(/floor:\s*(\d)/);
    if (!floorMatch) continue;
    const floor = Number(floorMatch[1]);
    const lmRegex = /\{\s*id:\s*'([^']+)',\s*label:\s*'([^']+)',\s*point:\s*\[([0-9.]+),\s*([0-9.]+)\]\s*\}/g;
    for (const m of block.matchAll(lmRegex)) {
      landmarks.push({
        id: m[1],
        name: m[2],
        floor,
        point: [Number(m[3]), Number(m[4])],
        description: `360° panoramic view at ${m[2]} on ${floor === 0 ? 'the Ground Floor' : `Level ${floor}`}.`,
      });
    }
  }

  // 3. Parse SEED_GALLERIES
  const galleries = [];
  const galSection = seedText.slice(
    seedText.indexOf('export const SEED_GALLERIES'),
    seedText.indexOf('export const SEED_ARTIFACTS'),
  );
  const galItemRegex = /id:\s*'([^']+)',\s*name:\s*'([^']+)',\s*floor:\s*(\d),\s*description:\s*\n?\s*'([^']+)'/g;
  for (const m of galSection.matchAll(galItemRegex)) {
    const id = m[1];
    const geo = galleryGeo[id];
    if (!geo) continue;
    galleries.push({
      id,
      name: m[2],
      floor: geo.floor,
      description: m[4],
      point: geo.centroid,
      keywords: [...tokenize(m[2])],
    });
  }

  // 4. Attach highlight artifact keywords to their parent gallery
  const artSection = seedText.slice(
    seedText.indexOf('export const SEED_ARTIFACTS'),
    seedText.indexOf('export const PRIMARY_ARTIFACT_IDS'),
  );
  const artRegex = /id:\s*'([^']+)',\s*name:\s*'([^']+)',\s*galleryId:\s*'([^']+)'/g;
  for (const m of artSection.matchAll(artRegex)) {
    const parent = galleries.find((g) => g.id === m[3]);
    if (parent) {
      parent.keywords.push(...tokenize(m[2]));
    }
  }

  // 5. Parse SEED_FACILITIES (e.g., Souvenir Shop, Café)
  const facilities = [];
  const facSection = seedText.slice(
    seedText.indexOf('export const SEED_FACILITIES'),
    seedText.indexOf('export const SEED_PROGRAMMES'),
  );
  const facRegex = /id:\s*'([^']+)',\s*type:\s*'([^']+)',\s*label:\s*['"]([^'"]+)['"],\s*floor:\s*(\d),\s*point:\s*\[([0-9.]+),\s*([0-9.]+)\]/g;
  for (const m of facSection.matchAll(facRegex)) {
    facilities.push({
      id: m[1],
      type: m[2],
      name: m[3],
      floor: Number(m[4]),
      point: [Number(m[5]), Number(m[6])],
      description: `360° panoramic view near ${m[3]}.`,
    });
  }

  return { galleries, landmarks, facilities };
}

function resolveFromGeography(slug, geo) {
  const slugTokens = tokenize(slug);
  if (slugTokens.length === 0) return null;

  let best = null;

  for (const gal of geo.galleries) {
    const kwSet = new Set(gal.keywords);
    const hits = slugTokens.filter((t) => kwSet.has(t));
    if (hits.length > 0) {
      const score = hits.length * 10 + (hits.length === slugTokens.length ? 4 : 0);
      if (!best || score > best.score) {
        best = {
          score,
          pin: [...gal.point],
          floor: gal.floor,
          areaName: gal.name,
          description: gal.description,
          source: `polygon (${gal.id})`,
        };
      }
    }
  }

  for (const lm of geo.landmarks) {
    const kwSet = new Set(tokenize(lm.name));
    const hits = slugTokens.filter((t) => kwSet.has(t));
    if (hits.length > 0) {
      const score = hits.length * 10;
      if (!best || score > best.score) {
        best = {
          score,
          pin: [...lm.point],
          floor: lm.floor,
          areaName: lm.name,
          description: lm.description,
          source: `polygon (${lm.id})`,
        };
      }
    }
  }

  for (const fac of geo.facilities) {
    const kwSet = new Set([...tokenize(fac.name), ...tokenize(fac.type)]);
    const hits = slugTokens.filter((t) => kwSet.has(t));
    if (hits.length > 0) {
      const score = hits.length * 9;
      if (!best || score > best.score) {
        best = {
          score,
          pin: [...fac.point],
          floor: fac.floor,
          areaName: fac.name,
          description: fac.description,
          source: `polygon (${fac.id})`,
        };
      }
    }
  }

  return best;
}

async function readSidecar(inputDirAbs, slug) {
  const sidecarPath = path.join(inputDirAbs, `${slug}.json`);
  try {
    const raw = await fs.readFile(sidecarPath, 'utf8');
    // Strip optional UTF-8 BOM (common on Windows editors/PowerShell)
    return JSON.parse(raw.replace(/^\uFEFF/, ''));
  } catch {
    return null;
  }
}

async function run() {
  const cfg = await loadConfig();
  const inputDirAbs = path.resolve(WEB_ROOT, cfg.inputDir);
  const publicOutAbs = path.resolve(WEB_ROOT, cfg.publicOutputDir);
  const thumbOutAbs = path.resolve(WEB_ROOT, cfg.thumbOutputDir);
  const manifestAbs = path.resolve(WEB_ROOT, cfg.manifestPath);
  const reportAbs = path.resolve(WEB_ROOT, cfg.reportPath);

  const dirEntries = await fs.readdir(inputDirAbs, { withFileTypes: true }).catch(() => null);
  const jpegFiles = (dirEntries ?? [])
    .filter((e) => e.isFile() && /\.(jpe?g)$/i.test(e.name))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b));

  // If the gitignored source folder isn't present (or empty) on this machine, keep prebuilt tracked assets intact.
  if (dirEntries === null || jpegFiles.length === 0) {
    const existingManifest = await fs.readFile(manifestAbs, 'utf8').catch(() => '');
    try {
      const parsed = JSON.parse(existingManifest);
      if (Array.isArray(parsed) && parsed.length > 0) {
        console.log(
          `[panoramas] Source folder '${cfg.inputDir}' not found or empty — keeping ${parsed.length} prebuilt 360° panoramas.`,
        );
        return;
      }
    } catch {
      // Fall through to normal build when no valid prebuilt manifest exists
    }
  }

  await fs.mkdir(publicOutAbs, { recursive: true });
  await fs.mkdir(thumbOutAbs, { recursive: true });

  // Clean stale generated JPEGs so deleted source images disappear automatically
  for (const dir of [publicOutAbs, thumbOutAbs]) {
    const existing = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of existing) {
      if (entry.isFile() && /\.(jpe?g)$/i.test(entry.name)) {
        await fs.unlink(path.join(dir, entry.name));
      }
    }
  }

  const geo = await loadMuseumGeography();

  const usedCentroidCounts = new Map();
  const draftEntries = [];

  for (const filename of jpegFiles) {
    const srcPath = path.join(inputDirAbs, filename);
    const id = slugifyFilename(filename);
    const meta = await sharp(srcPath).metadata();
    const width = meta.width ?? 0;
    const height = meta.height ?? 0;
    const ratio = height > 0 ? width / height : 0;
    const ratioValid = ratio >= cfg.ratioMin && ratio <= cfg.ratioMax;

    const sidecar = await readSidecar(inputDirAbs, id);
    const fallbackTitle = titleCaseFromSlug(id);
    const geoMatch = resolveFromGeography(id, geo);

    let title = fallbackTitle;
    if (sidecar?.title) {
      title = String(sidecar.title);
    } else if (geoMatch) {
      // Combine matched gallery/area name with slug detail if distinct
      const cleanArea = geoMatch.areaName.split('·')[0].trim();
      title =
        cleanArea.toLowerCase().includes(fallbackTitle.toLowerCase()) ||
        fallbackTitle.toLowerCase().includes(cleanArea.toLowerCase())
          ? cleanArea
          : `${cleanArea} — ${fallbackTitle}`;
    }

    const description =
      sidecar?.description ??
      geoMatch?.description ??
      `Full-screen 360° panoramic view of ${title} inside the Grand Egyptian Museum.`;

    let pin = null;
    let floor = 0;
    let pinSource = 'unresolved';

    if (!ratioValid) {
      pin = null;
      pinSource = 'invalid-ratio';
    } else if (Array.isArray(sidecar?.pin) && sidecar.pin.length === 2) {
      pin = [Number(sidecar.pin[0]), Number(sidecar.pin[1])];
      floor = typeof sidecar.floor === 'number' ? sidecar.floor : geoMatch?.floor ?? 0;
      pinSource = 'sidecar';
    } else if (geoMatch) {
      const key = `${geoMatch.floor}:${geoMatch.pin[0]},${geoMatch.pin[1]}`;
      const seen = usedCentroidCounts.get(key) ?? 0;
      usedCentroidCounts.set(key, seen + 1);
      // Slight deterministic offset inside the polygon when two panoramas share one gallery
      const offsetX = seen === 0 ? 0 : (seen % 2 === 1 ? 0.055 : -0.055);
      const offsetY = seen === 0 ? 0 : 0.035;
      pin = [
        Number(Math.min(0.95, Math.max(0.05, geoMatch.pin[0] + offsetX)).toFixed(4)),
        Number(Math.min(0.92, Math.max(0.08, geoMatch.pin[1] + offsetY)).toFixed(4)),
      ];
      floor = geoMatch.floor;
      pinSource = geoMatch.source;
    }

    const outPublicFile = `${id}.jpg`;
    const outPublicAbs = path.join(publicOutAbs, outPublicFile);
    const outThumbAbs = path.join(thumbOutAbs, outPublicFile);
    let deliveredWidth = width;
    let deliveredHeight = height;

    if (ratioValid) {
      if (width > cfg.maxWidth) {
        const resized = await sharp(srcPath)
          .resize({ width: cfg.maxWidth, withoutEnlargement: true })
          .jpeg({ quality: 86, mozjpeg: true })
          .toFile(outPublicAbs);
        deliveredWidth = resized.width;
        deliveredHeight = resized.height;
      } else {
        await fs.copyFile(srcPath, outPublicAbs);
      }

      await sharp(srcPath)
        .resize(cfg.thumbWidth, cfg.thumbHeight, { fit: 'fill' })
        .jpeg({ quality: cfg.thumbQuality, mozjpeg: true })
        .toFile(outThumbAbs);
    }

    draftEntries.push({
      id,
      sourceFilename: filename,
      title,
      description,
      path: `/panoramas/${outPublicFile}`,
      thumbPath: `/panoramas/thumbs/${outPublicFile}`,
      width,
      height,
      deliveredWidth,
      deliveredHeight,
      ratio: Number(ratio.toFixed(4)),
      floor,
      pin,
      pinSource,
      rawNeighbours: Array.isArray(sidecar?.neighbours) ? sidecar.neighbours : [],
      status: ratioValid ? 'ok' : 'invalid-ratio',
    });
  }

  // Validate neighbour references — drop any hotspot pointing at missing or invalid-ratio panoramas
  const validById = new Map(
    draftEntries.filter((e) => e.status === 'ok').map((e) => [e.id, e]),
  );

  const manifest = draftEntries.map((entry) => {
    const neighbours = entry.rawNeighbours
      .map((n) => {
        const targetId = typeof n === 'string' ? n : n?.id ?? n?.targetId;
        if (!targetId || targetId === entry.id) return null;
        const target = validById.get(targetId);
        if (!target) return null;
        const direction = typeof n === 'object' && n?.direction ? String(n.direction) : 'ahead';
        return {
          id: target.id,
          label:
            typeof n === 'object' && n?.label
              ? String(n.label)
              : `${target.title}, ${direction}`,
          direction,
          yaw: typeof n === 'object' && typeof n?.yaw === 'number' ? n.yaw : 0,
          pitch: typeof n === 'object' && typeof n?.pitch === 'number' ? n.pitch : -2,
        };
      })
      .filter(Boolean);

    return {
      id: entry.id,
      title: entry.title,
      description: entry.description,
      path: entry.path,
      thumbPath: entry.thumbPath,
      width: entry.width,
      height: entry.height,
      floor: entry.floor,
      pin: entry.pin,
      neighbours,
      status: entry.status,
    };
  });

  await fs.writeFile(manifestAbs, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  // Build panorama-report.md — invalid-ratio & unresolved entries sorted to the top
  const sortedForReport = [...draftEntries].sort((a, b) => {
    const rank = (x) => (x.status !== 'ok' ? 0 : x.pin === null ? 1 : 2);
    return rank(a) - rank(b) || a.id.localeCompare(b.id);
  });

  const validCount = draftEntries.filter((e) => e.status === 'ok').length;
  const pinnedCount = draftEntries.filter((e) => e.status === 'ok' && e.pin !== null).length;
  const unresolvedCount = draftEntries.filter((e) => e.status === 'ok' && e.pin === null).length;
  const invalidCount = draftEntries.filter((e) => e.status !== 'ok').length;

  const lines = [
    '# Panorama Build Report',
    '',
    `- **Chosen input folder:** \`${cfg.inputDir}\` (resolved: \`${path.relative(path.resolve(WEB_ROOT, '../..'), inputDirAbs) || '.'}\`, selected for having the most 2:1 equirectangular JPEGs in the repository)`,
    `- **Total JPEGs scanned:** ${draftEntries.length}`,
    `- **Passed 2:1 ratio check (${cfg.ratioMin}–${cfg.ratioMax}):** ${validCount}`,
    `- **Invalid ratio (excluded from map):** ${invalidCount}`,
    `- **Pinned on floorplan:** ${pinnedCount}`,
    `- **Unresolved pin (needs sidecar or map placement):** ${unresolvedCount}`,
    '',
    '| File | Slug (`id`) | Real Dimensions | Ratio Check | Resolved Title | Floor | Pin Source | Pin `[x, y]` |',
    '|---|---|---|---|---|---|---|---|',
    ...sortedForReport.map((e) => {
      const checkLabel =
        e.status === 'ok' ? `PASS (${e.ratio})` : `INVALID (${e.ratio})`;
      const pinStr = e.pin ? `[${e.pin[0]}, ${e.pin[1]}]` : '`null` (no marker)';
      const floorStr = e.pin ? String(e.floor) : '—';
      return `| \`${e.sourceFilename}\` | \`${e.id}\` | ${e.width}×${e.height} | ${checkLabel} | ${e.title} | ${floorStr} | ${e.pinSource} | ${pinStr} |`;
    }),
    '',
    'To assign or refine any panorama pin, floor, title, or Street View hotspots without changing app code, add an optional `<slug>.json` sidecar next to the JPEG in the input folder with `{ "title": "...", "floor": 0, "pin": [0.42, 0.55], "neighbours": [{ "id": "other-slug", "direction": "ahead", "yaw": 12, "pitch": -2 }] }` and re-run `npm run panoramas`.',
    '',
  ];

  await fs.writeFile(reportAbs, lines.join('\n'), 'utf8');

  console.log(
    `[panoramas] Built ${validCount}/${draftEntries.length} valid 360° panoramas (${pinnedCount} pinned, ${unresolvedCount} unresolved, ${invalidCount} invalid-ratio) from ${cfg.inputDir}`,
  );
}

run().catch((err) => {
  console.error('[panoramas] Build failed:', err);
  process.exit(1);
});

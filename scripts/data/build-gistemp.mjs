#!/usr/bin/env node
/**
 * NASA GISTEMP v4 (2x2 degree monthly grid, anomalies vs 1951-1980) -> annual frames for the globe + a provenance entry.
 * Download -> gunzip -> classic-netCDF read -> annual means -> public/data/gistemp-annual.{bin,json}.
 * Fail-soft with a recorded reason: the site then says "unavailable (why)" and shows no temperature numbers.
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import { curlDownload } from '../lib/http.mjs';
import { readManifest, writeManifest, markUnavailable, clearUnavailable } from '../lib/manifest.mjs';
import { buildGistemp } from './gistemp-build.mjs';
import { parseGlobalMeans } from './gistemp-global.mjs';

for (const ev of ['uncaughtException', 'unhandledRejection']) {
  process.on(ev, (e) => { markUnavailable('temperature', `script error: ${e?.message ?? e}`); process.exit(0); });
}
const URL = process.env.GISS_URL ?? 'https://data.giss.nasa.gov/pub/gistemp/gistemp1200_GHCNv4_ERSSTv5.nc.gz';
const GLOBAL_URL = process.env.GISS_GLOBAL_URL ?? 'https://data.giss.nasa.gov/gistemp/tabledata_v4/GLB.Ts+dSST.csv';
const CACHE = '.cache/gistemp.nc.gz';
const m0 = readManifest() ?? { generatedAt: new Date().toISOString(), textures: [] };
if (!fs.existsSync('public/data/manifest.json')) writeManifest(m0);

fs.mkdirSync('.cache', { recursive: true });
const note = (k, why) => markUnavailable(k, why);

// 1. NASA's published global means (small text file). Its figures are the official ones, so they win where both exist.
let official = [];
const gd = curlDownload(GLOBAL_URL, '.cache/GLB.Ts+dSST.csv', { timeout: 120 });
if (gd.ok) { try { official = parseGlobalMeans(fs.readFileSync('.cache/GLB.Ts+dSST.csv', 'utf8')); } catch { official = []; } }
const officialWhy = gd.ok ? (official.length < 50 ? `only ${official.length} annual values found in the global-mean table (format changed?)` : '') : `could not download ${GLOBAL_URL.split('/').pop()}: ${gd.error}`;
if (official.length < 50) official = [];

// 2. The 2 x 2 degree grid (a big compressed NetCDF): gives the map. If it cannot be read, the layer still works without the map.
let g = null, gridWhy = '';
if (!fs.existsSync(CACHE) || fs.statSync(CACHE).size < 1e6) {
  const d = curlDownload(URL, CACHE, { timeout: 300 });
  if (!d.ok) { fs.rmSync(CACHE, { force: true }); gridWhy = `could not download ${URL.split('/').pop()}: ${d.error}`; }
}
if (!gridWhy) {
  try {
    let buf = fs.readFileSync(CACHE);
    if (buf[0] === 0x1f && buf[1] === 0x8b) buf = zlib.gunzipSync(buf);
    g = buildGistemp(buf);
    if (g.years.length < 50) { gridWhy = `only ${g.years.length} complete years found in the grid (format changed?)`; g = null; }
  } catch (e) { gridWhy = `could not read the grid: ${e.message}`; g = null; }
}
if (!g && !official.length) { note('temperature', `${officialWhy}; and the grid: ${gridWhy}`); process.exit(0); }

const now = new Date().toISOString();
const offByYear = new Map(official.map((o) => [o.year, o.anomaly]));
const years = g ? g.years : official.map((o) => o.year);
const derived = new Map((g?.global ?? []).map((x) => [x.year, x.anomaly]));
const global = years.map((y) => ({ year: y, anomaly: offByYear.get(y) ?? derived.get(y) ?? null }));
const derivedYears = years.filter((y) => !offByYear.has(y) && derived.has(y));
const globalNote = official.length
  ? `NASA's published global mean (Land-Ocean Temperature Index), January to December${derivedYears.length ? `; for ${derivedYears.length} years it is derived from the grid instead` : ''}.`
  : "Area-weighted mean of the gridded cells that have data. NASA's headline global figure uses additional steps, so values can differ slightly.";
const meta = {
  years, nLat: g?.nLat ?? 0, nLon: g?.nLon ?? 0, cellDeg: g?.cellDeg ?? 0, baseline: '1951–1980', units: '°C', retrievedAt: now,
  hasGrid: !!g, gridNote: g ? '' : `The map is unavailable (${gridWhy}); the global means below are NASA's published table.`,
  encoding: '1 byte per cell: 0 = no data, otherwise round(anomaly in °C × 10) + 128',
  global, globalNote,
  source: { name: 'NASA GISS Surface Temperature Analysis (GISTEMP v4)', url: 'https://data.giss.nasa.gov/gistemp/', file: g ? URL : GLOBAL_URL, citation: 'GISTEMP Team, NASA Goddard Institute for Space Studies; Lenssen et al. (2019)', license: 'NASA data, freely available; cite as requested on the GISTEMP page' },
};
if (g) fs.writeFileSync('public/data/gistemp-annual.bin', g.frames); else fs.rmSync('public/data/gistemp-annual.bin', { force: true });
fs.writeFileSync('public/data/gistemp-annual.json', JSON.stringify(meta));
const entry = { id: 'gistemp-annual', title: `Surface temperature anomaly (NASA GISTEMP v4)${g ? '' : ', global mean only'}`, source: meta.source.name, url: meta.source.url, coverage: `${years[0]}–${years.at(-1)} (annual means${g ? `, ${g.cellDeg}°×${g.cellDeg}° grid` : ', no map'})`, units: '°C anomaly vs 1951–1980', retrievedAt: now, license: meta.source.license, kind: 'observed' };
let m1 = clearUnavailable({ ...m0, datasets: [...(m0.datasets ?? []).filter((d) => d.id !== 'gistemp-annual'), entry] }, 'temperature');
if (!g) m1 = { ...m1, unavailable: { ...(m1.unavailable ?? {}), temperature_map: gridWhy } };
else m1 = clearUnavailable(m1, 'temperature_map');
writeManifest(m1);
console.log(`gistemp: ${years.length} annual means ${years[0]}-${years.at(-1)}; global means from ${official.length ? 'NASA\'s table' : 'the grid'}${g ? `; map: ${g.nLat}x${g.nLon} grid (${(g.frames.length / 1e6).toFixed(2)} MB)` : `; NO MAP (${gridWhy})`}; latest ${global.at(-1)?.anomaly} °C`);

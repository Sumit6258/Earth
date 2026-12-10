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

for (const ev of ['uncaughtException', 'unhandledRejection']) {
  process.on(ev, (e) => { markUnavailable('temperature', `script error: ${e?.message ?? e}`); process.exit(0); });
}
const URL = process.env.GISS_URL ?? 'https://data.giss.nasa.gov/pub/gistemp/gistemp1200_GHCNv4_ERSSTv5.nc.gz';
const CACHE = '.cache/gistemp.nc.gz';
const m0 = readManifest() ?? { generatedAt: new Date().toISOString(), textures: [] };
if (!fs.existsSync('public/data/manifest.json')) writeManifest(m0);

fs.mkdirSync('.cache', { recursive: true });
if (!fs.existsSync(CACHE) || fs.statSync(CACHE).size < 1e6) {
  const d = curlDownload(URL, CACHE, { timeout: 300 });
  if (!d.ok) { fs.rmSync(CACHE, { force: true }); markUnavailable('temperature', `could not download ${URL.split('/').pop()}: ${d.error}`); process.exit(0); }
}
let buf = fs.readFileSync(CACHE);
if (buf[0] === 0x1f && buf[1] === 0x8b) buf = zlib.gunzipSync(buf);
let g;
try { g = buildGistemp(buf); } catch (e) { markUnavailable('temperature', `could not read the file: ${e.message}`); process.exit(0); }
if (g.years.length < 50) { markUnavailable('temperature', `only ${g.years.length} complete years found (format changed?)`); process.exit(0); }

const now = new Date().toISOString();
fs.writeFileSync('public/data/gistemp-annual.bin', g.frames);
const meta = {
  years: g.years, nLat: g.nLat, nLon: g.nLon, cellDeg: g.cellDeg, baseline: '1951–1980', units: '°C', retrievedAt: now,
  encoding: '1 byte per cell: 0 = no data, otherwise round(anomaly in °C × 10) + 128',
  global: g.global,
  globalNote: 'Area-weighted mean of the gridded cells that have data. NASA\'s headline global figure uses additional steps, so values can differ slightly.',
  source: { name: 'NASA GISS Surface Temperature Analysis (GISTEMP v4)', url: 'https://data.giss.nasa.gov/gistemp/', file: URL, citation: 'GISTEMP Team, NASA Goddard Institute for Space Studies; Lenssen et al. (2019)', license: 'NASA data, freely available; cite as requested on the GISTEMP page' },
};
fs.writeFileSync('public/data/gistemp-annual.json', JSON.stringify(meta));
const entry = { id: 'gistemp-annual', title: 'Surface temperature anomaly (NASA GISTEMP v4)', source: meta.source.name, url: meta.source.url, coverage: `${g.years[0]}–${g.years.at(-1)} (annual means, ${g.cellDeg}°×${g.cellDeg}° grid)`, units: '°C anomaly vs 1951–1980', retrievedAt: now, license: meta.source.license, kind: 'observed' };
writeManifest(clearUnavailable({ ...m0, datasets: [...(m0.datasets ?? []).filter((d) => d.id !== 'gistemp-annual'), entry] }, 'temperature'));
console.log(`gistemp: ${g.years.length} annual frames ${g.years[0]}-${g.years.at(-1)} on a ${g.nLat}x${g.nLon} grid (${(g.frames.length / 1e6).toFixed(2)} MB); latest global mean ${g.global.at(-1).anomaly} °C`);

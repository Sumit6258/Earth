#!/usr/bin/env node
/** Writes public/data/ar6-scenarios.json and its provenance entry. Needs no network: the numbers are published tables (see ar6-table.mjs). */
import fs from 'node:fs';
import { readManifest, writeManifest, clearUnavailable } from '../lib/manifest.mjs';
import { AR6 } from './ar6-table.mjs';

const now = new Date().toISOString();
fs.mkdirSync('public/data', { recursive: true });
fs.writeFileSync('public/data/ar6-scenarios.json', JSON.stringify({ ...AR6, retrievedAt: now }));
const m0 = readManifest() ?? { generatedAt: now, textures: [] };
const entry = { id: 'ar6-scenarios', title: 'Global warming scenarios (IPCC AR6)', source: AR6.source.name, url: AR6.source.url, coverage: '2021–2100 (20-year averages: 2021–2040, 2041–2060, 2081–2100)', units: '°C vs 1850–1900; m vs 1995–2014', retrievedAt: now, license: AR6.source.license, kind: 'projection' };
writeManifest(clearUnavailable({ ...m0, datasets: [...(m0.datasets ?? []).filter((d) => d.id !== 'ar6-scenarios'), entry] }, 'scenarios'));
console.log(`ar6: ${AR6.scenarios.length} scenarios x ${AR6.periods.length} periods written`);

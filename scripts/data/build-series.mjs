#!/usr/bin/env node
/** One-number-per-year series (sea ice, forest area) -> public/data/series-<id>.json plus a provenance entry. Fail-soft: a series that cannot be built is simply absent, with the reason on the page and in the CI summary. */
import fs from 'node:fs';
import { readManifest, writeManifest, markUnavailable, clearUnavailable } from '../lib/manifest.mjs';
import { SOURCES } from './series-sources.mjs';

fs.mkdirSync('public/data', { recursive: true });
if (!fs.existsSync('public/data/manifest.json')) writeManifest(readManifest() ?? { generatedAt: new Date().toISOString(), textures: [] });
for (const s of SOURCES) {
  try {
    const { rows, file } = await s.load(process.env);
    const now = new Date().toISOString();
    const years = rows.map((r) => r.year), values = rows.map((r) => Math.round(r.value * 10000) / 10000);
    fs.writeFileSync(`public/data/series-${s.id}.json`, JSON.stringify({ id: s.id, title: s.title, label: s.label, unit: s.unit, decimals: s.decimals, extreme: s.extreme, signed: !!s.signed, baseline: s.baseline ?? '', note: s.note, years, values, retrievedAt: now, source: { ...s.source, file } }));
    const m = readManifest();
    const entry = { id: `series-${s.id}`, title: s.title, source: s.source.name, url: s.source.url, coverage: `${years[0]}–${years.at(-1)} (annual)`, units: s.unit, retrievedAt: now, license: s.source.license, kind: 'observed' };
    writeManifest(clearUnavailable({ ...m, datasets: [...(m.datasets ?? []).filter((d) => d.id !== entry.id), entry] }, s.id));
    console.log(`series ${s.id}: ${years.length} years ${years[0]}-${years.at(-1)}, latest ${values.at(-1)} ${s.unit}`);
  } catch (e) {
    fs.rmSync(`public/data/series-${s.id}.json`, { force: true });
    markUnavailable(s.id, e instanceof Error ? e.message : String(e));
  }
}
process.exit(0);

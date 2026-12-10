// GISTEMP monthly grid (netCDF classic) -> annual frames, one byte per cell. Pure and testable: no network, no files.
// Byte encoding: 0 = no data, otherwise round(anomaly_in_degC * 10) + 128 (0.1 degC steps, -12.7..+12.7).
import { readClassic } from './netcdf-classic.mjs';

export function buildGistemp(buf) {
  const nc = readClassic(buf);
  const lat = nc.read('lat'), lon = nc.read('lon'), time = nc.read('time'), raw = nc.read('tempanomaly');
  const nLat = lat.length, nLon = lon.length, cells = nLat * nLon;
  if (raw.length !== time.length * cells) throw new Error('tempanomaly does not have the shape time x lat x lon');
  const cell = 180 / nLat;
  if (Math.abs(360 / nLon - cell) > 1e-9) throw new Error('the grid is not regular with square cells');
  const m = /days since (\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(nc.attr('time', 'units') ?? ''));
  if (!m) throw new Error(`unexpected time units "${nc.attr('time', 'units')}"`);
  const t0 = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const scale = Number(nc.attr('tempanomaly', 'scale_factor') ?? 1), offset = Number(nc.attr('tempanomaly', 'add_offset') ?? 0), fill = nc.attr('tempanomaly', '_FillValue');

  // Place every source row/column by its coordinate, so ascending or descending latitude and -180..180 or 0..360 longitude all work.
  const rowOf = Array.from(lat, (v) => Math.min(nLat - 1, Math.max(0, Math.floor((v + 90) / cell))));
  const colOf = Array.from(lon, (v) => Math.min(nLon - 1, Math.floor((((v + 180) % 360) + 360) % 360 / cell)));

  const byYear = new Map();
  time.forEach((d, i) => { const y = new Date(t0 + d * 86400000).getUTCFullYear(); if (!byYear.has(y)) byYear.set(y, []); byYear.get(y).push(i); });
  const years = [...byYear.keys()].filter((y) => byYear.get(y).length === 12).sort((a, b) => a - b); // complete years only
  const frames = new Uint8Array(years.length * cells), global = [];
  const w = Array.from({ length: nLat }, (_, r) => Math.cos((((r + 0.5) * cell - 90) * Math.PI) / 180));
  years.forEach((y, yi) => {
    const idx = byYear.get(y);
    let sw = 0, swa = 0;
    for (let i = 0; i < nLat; i++) {
      for (let j = 0; j < nLon; j++) {
        let s = 0, c = 0;
        for (const ti of idx) { const v = raw[(ti * nLat + i) * nLon + j]; if (v !== fill) { s += v; c++; } }
        if (c < 8) continue; // an annual mean needs at least 8 of the 12 months
        const a = (s / c) * scale + offset, r = rowOf[i];
        frames[yi * cells + r * nLon + colOf[j]] = Math.max(1, Math.min(255, Math.round(a * 10) + 128));
        sw += w[r]; swa += w[r] * a;
      }
    }
    global.push({ year: y, anomaly: sw ? Math.round((swa / sw) * 1000) / 1000 : null });
  });
  return { years, nLat, nLon, cellDeg: cell, frames, global };
}

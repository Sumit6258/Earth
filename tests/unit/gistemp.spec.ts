import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { readClassic } from '../../scripts/data/netcdf-classic.mjs';
import { buildGistemp } from '../../scripts/data/gistemp-build.mjs';

const fx = (n: string) => fs.readFileSync(`tests/fixtures/${n}`);
// the generating formula of the fixtures (written by scipy, an independent netCDF writer)
const val = (m: number, i: number, j: number) => ((m * 7 + i * 31 + j * 3) % 400) - 100;
const annual = (year: number, i: number, j: number) => {
  const ms = Array.from({ length: 12 }, (_, k) => (year - 2000) * 12 + k).filter((m) => !(i === 0 && j === 0) && !(m < 5 && i === 2 && j === 2));
  return ms.length >= 8 ? (ms.reduce((s, m) => s + val(m, i, j), 0) / ms.length) * 0.01 : null;
};
const byteOf = (a: number | null) => (a === null ? 0 : Math.round(a * 10) + 128);

test('U-11 netCDF classic reader matches an independent writer, in both file layouts @M3', () => {
  for (const name of ['mini-gistemp.nc', 'mini-gistemp-64bit.nc']) {
    const nc = readClassic(fx(name));
    expect(nc.numrecs).toBe(24);
    expect(nc.attr('tempanomaly', '_FillValue')).toBe(32767);
    expect(Number(nc.attr('tempanomaly', 'scale_factor'))).toBeCloseTo(0.01, 6);
    const raw = nc.read('tempanomaly');
    let bad = 0;
    for (let m = 0; m < 24; m++) for (let i = 0; i < 6; i++) for (let j = 0; j < 12; j++) {
      const e = (i === 0 && j === 0) || (m < 5 && i === 2 && j === 2) ? 32767 : val(m, i, j);
      if (raw[(m * 6 + i) * 12 + j] !== e) bad++;
    }
    expect(bad, name).toBe(0);
  }
  expect(() => readClassic(Buffer.from('\x89HDF\r\n\x1a\n0000'))).toThrow(/NetCDF-4/);
});

test('U-12 annual frames: complete years only, 8-of-12 rule, gaps stay gaps, orientation by coordinate @M3', () => {
  const a = buildGistemp(fx('mini-gistemp.nc'));
  expect(a.years).toEqual([2000, 2001]);
  expect([a.nLat, a.nLon, a.cellDeg]).toEqual([6, 12, 30]);
  for (const [yi, year] of a.years.entries()) {
    for (let i = 0; i < 6; i++) for (let j = 0; j < 12; j++) {
      expect(a.frames[yi * 72 + i * 12 + j], `year ${year} cell ${i},${j}`).toBe(byteOf(annual(year, i, j)));
    }
  }
  expect(a.frames[0]).toBe(0);                    // the permanent gap stays a gap
  expect(a.frames[2 * 12 + 2]).toBe(0);           // 7 valid months in 2000: not enough for an annual mean
  expect(a.frames[72 + 2 * 12 + 2]).not.toBe(0);  // but fine in 2001
  expect(a.global.every((g) => g.anomaly !== null && Math.abs(g.anomaly) < 3)).toBe(true);
  // the same physical data stored with DESCENDING latitude and 0..360 longitude must give identical frames
  const f = buildGistemp(fx('mini-gistemp-flipped.nc'));
  expect(Buffer.from(f.frames).equals(Buffer.from(a.frames))).toBe(true);
  expect(buildGistemp(fx('mini-gistemp-64bit.nc')).global).toEqual(a.global);
});

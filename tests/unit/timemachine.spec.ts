import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { buildGistemp } from '../../scripts/data/gistemp-build.mjs';
import { decodeAnomaly, frameFor, valueAt, temperatureAtYear, type Gistemp } from '../../src/data/gistemp';
import { TimeStore } from '../../src/app/time';
import { RAMP, RAMP_RANGE, rampCss } from '../../src/data/ramp';

const built = buildGistemp(fs.readFileSync('tests/fixtures/mini-gistemp.nc'));
const g: Gistemp = { meta: { years: built.years, nLat: built.nLat, nLon: built.nLon, cellDeg: built.cellDeg, baseline: '1951–1980', units: '°C', retrievedAt: 'x', global: built.global, globalNote: '', source: { name: 'n', url: 'u', citation: 'c', license: 'l' } }, frames: built.frames };

test('U-13 temperature data: byte decoding, cell lookup by coordinate, honest coverage @M3', () => {
  expect(decodeAnomaly(0)).toBeNull();
  expect(decodeAnomaly(128)).toBe(0);
  expect(decodeAnomaly(138)).toBeCloseTo(1, 9);
  expect(decodeAnomaly(78)).toBeCloseTo(-5, 9);
  // fixture grid: 30-degree cells, centres at lat -75..75 (north = row 5) and lon -165..165; cell (row 3, col 7) is centred on 15N, 45E
  const f = frameFor(g, 2000)!;
  expect(f.length).toBe(72);
  expect(valueAt(g, 2000, 15, 45)).toBe(decodeAnomaly(f[3 * 12 + 7]));
  expect(valueAt(g, 2000, 29.9, 59.9)).toBe(valueAt(g, 2000, 15, 45)); // anywhere inside the same cell (lat 0..30, lon 30..60)
  expect(valueAt(g, 2000, 0.1, 30.1)).toBe(valueAt(g, 2000, 15, 45));
  expect(valueAt(g, 2000, 15, 60.1)).toBe(decodeAnomaly(f[3 * 12 + 8])); // the next cell east
  expect(valueAt(g, 2000, -75, -165)).toBeNull();                       // the permanent gap (row 0, col 0)
  expect(valueAt(g, 1990, 15, 45)).toBeNull();                          // a year the analysis does not have
  expect(valueAt(g, 2000, 15, 45 + 360)).toBe(valueAt(g, 2000, 15, 45)); // longitude wraps
  expect(temperatureAtYear(g, 2001)).toMatchObject({ kind: 'observed', year: 2001 });
  const before = temperatureAtYear(g, 1999), after = temperatureAtYear(g, 2050);
  expect(before.kind === 'none' && before.reason).toMatch(/starts in 2000/);
  expect(after.kind === 'none' && after.reason).toMatch(/latest complete year.*2001/);
});

test('U-14 the shared year: immediate callback, change notifications, unsubscribe, no junk @M3', () => {
  const t = new TimeStore(2020.4), seen: number[] = [];
  expect(t.year).toBe(2020);
  const off = t.subscribe((y) => seen.push(y));
  t.set(2021); t.set(2021); t.set(NaN); t.set(1999.6);
  expect(seen).toEqual([2020, 2021, 2000]);
  off(); t.set(1950);
  expect(seen).toEqual([2020, 2021, 2000]);
  expect(t.year).toBe(1950);
});

test('U-15 one colour ramp: legend and globe shader cannot drift apart @M3', () => {
  expect(RAMP.map(([v]) => v)).toEqual([-5, -2.5, -1, 0, 1, 2.5, 5]);
  expect(RAMP[0][0]).toBe(-RAMP_RANGE); expect(RAMP.at(-1)![0]).toBe(RAMP_RANGE);
  const css = rampCss();
  expect(css).toContain('#2166ac 0.0%'); expect(css).toContain('#f7f7f7 50.0%'); expect(css).toContain('#b2182b 100.0%');
  const shader = fs.readFileSync('src/render/three/shaders/surface.frag.glsl', 'utf8');
  const stops = /float s\[7\] = float\[7\]\(([^)]*)\)/.exec(shader)![1].split(',').map(Number);
  expect(stops).toEqual(RAMP.map(([v]) => v));                                // the shader interpolates between exactly these stops
});

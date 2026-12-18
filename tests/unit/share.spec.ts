import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { fromQuery, toQuery } from '../../src/app/deeplink';
import { captureShare, applyShare, shareHref } from '../../src/app/share';
import { TimeStore } from '../../src/app/time';
import { renderGlobe } from '../../scripts/textures/og-render.mjs';

test('U-22 share links: the year is validated, state is captured per mode, and a link restores what it carries @M5', () => {
  // the year: whole numbers inside the timeline, nothing else
  for (const y of ['1850', '1990', '2100']) expect(fromQuery(`y=${y}`).state.year).toBe(Number(y));
  for (const y of ['1849', '2101', 'abc', '1990.5', '', '1e3', '-5']) { const r = fromQuery(`y=${y}`); expect(r.state.year, y).toBeUndefined(); expect(r.errors, y).toContain('y'); }
  // story mode: a link carries the chapter; the opening needs nothing at all
  expect(captureShare({ mode: 'story', chapter: 'the-air', year: 1990, rig: { lon: 1, lat: 2, alt: 3e6 }, temperatureOn: true, scenario: 'ssp245' })).toEqual({ chapter: 'the-air' });
  expect(captureShare({ mode: 'story', chapter: 'living-planet', year: 2025, rig: null, temperatureOn: false, scenario: null })).toEqual({});
  expect(shareHref('https://e.test', '/', {})).toBe('https://e.test/');
  // free exploration: everything that makes the view what it is
  const s = captureShare({ mode: 'explore', chapter: 'living-planet', year: 1990, rig: { lon: -40.123456, lat: 30.5, alt: 4_000_000.4 }, temperatureOn: true, scenario: 'ssp585' });
  expect(s).toEqual({ view: 'three', year: 1990, lat: 30.5, lon: -40.123456, alt: 4_000_000.4, layers: ['temperature'], scenario: 'ssp585' });
  const href = shareHref('https://e.test', '/earth/', s);
  expect(href).toBe('https://e.test/earth/?view=three&lat=30.5&lon=-40.1235&alt=4000000&l=temperature&y=1990&s=ssp585');
  expect(fromQuery(new URL(href).search).errors).toEqual([]);
  expect(captureShare({ mode: 'explore', chapter: '', year: 2025, rig: null, temperatureOn: false, scenario: 'ssp999' })).toEqual({ view: 'three', year: 2025 }); // an unknown scenario is never written
  // restoring: clamps the year to the timeline, switches the layer and scenario, and says whether it is a free-exploration state
  const t = new TimeStore(2025), log: string[] = [];
  const explore = applyShare(fromQuery(new URL(href).search).state, { time: t, range: [1880, 2100], setTemperature: (on) => log.push(`temp:${on}`), setScenario: (id) => log.push(`scenario:${id}`) });
  expect(explore).toBe(true); expect(t.year).toBe(1990); expect(log).toEqual(['temp:true', 'scenario:ssp585']);
  applyShare({ year: 2100 }, { time: t, range: [1880, 2050], setTemperature: () => {}, setScenario: () => {} });
  expect(t.year).toBe(2050);                                                                                     // a year the timeline does not have is clamped, not trusted
  expect(applyShare({ chapter: 'the-air' }, { time: t, range: null, setTemperature: () => {}, setScenario: () => {} })).toBe(false);
  // whatever else is in the URL is dropped and reported, never applied
  const bad = fromQuery('y=abc&lat=999&c=%3Cscript%3E&l=a,b,c,d,e,f,g&s=ssp999');
  expect(bad.state).toEqual({}); expect(bad.errors.sort()).toEqual(['c', 'l', 'lat', 's', 'y']);
});

// a texture whose colour says where on Earth a pixel is: R = longitude, G = latitude (north is small G)
const TW = 720, TH = 360, tex = Buffer.alloc(TW * TH * 3);
for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) { const o = (y * TW + x) * 3; tex[o] = Math.round((x / TW) * 255); tex[o + 1] = Math.round((y / TH) * 255); tex[o + 2] = 128; }
const texture = { data: tex, width: TW, height: TH, channels: 3 };
const at = (buf: Buffer, w: number, x: number, y: number) => { const o = (y * w + x) * 3; return [buf[o], buf[o + 1], buf[o + 2]]; };

test('U-23 social-card globe: the right place at the centre, east to the right, north up, a lit side and a rim @M5', () => {
  const o = { w: 400, h: 300, cx: 200, cy: 150, R: 120, lon0: 20, lat0: 10 };
  const flat = renderGlobe(texture, { ...o, flat: true });
  const [r, g] = at(flat, 400, 200, 150);
  expect(Math.abs(r - ((20 + 180) / 360) * 255)).toBeLessThan(3);   // the centre shows 20 E
  expect(Math.abs(g - ((90 - 10) / 180) * 255)).toBeLessThan(3);    // ... 10 N
  expect(at(flat, 400, 200 + 100, 150)[0]).toBeGreaterThan(r + 20); // east of the centre is further east (not mirrored)
  expect(at(flat, 400, 200, 150 - 100)[1]).toBeLessThan(g - 20);    // north of the centre is further north
  expect(at(flat, 400, 5, 5)).toEqual([0, 0, 0]);                   // space is black
  const lit = renderGlobe(texture, o);
  const bright = (x: number, y: number) => at(lit, 400, x, y).reduce((a, b) => a + b, 0);
  expect(bright(200 - 70, 150 - 60)).toBeGreaterThan(bright(200 + 70, 150 + 60) * 1.4);   // the Sun is upper left: that side is brighter
  const [rr, , bb] = at(lit, 400, 200 - 85, 150 - 90 + 2 - 0);                               // atmosphere just outside the disc on the lit side
  const rimPx = at(lit, 400, Math.round(200 - 0.707 * 124), Math.round(150 - 0.707 * 124));
  expect(rimPx[2]).toBeGreaterThan(rimPx[0]); expect(rimPx[2]).toBeGreaterThan(8); void rr; void bb; // a blue glow, not black
});

test('U-24 build-og writes a 1200 x 630 JPEG from the texture, and does nothing (successfully) without one @M5', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'og-'));
  const script = path.resolve('scripts/textures/build-og.mjs');
  const run = () => execFileSync('node', [script], { cwd: dir, encoding: 'utf8' });
  expect(run()).toMatch(/skipped/);                                  // no texture: exit 0, say so
  fs.mkdirSync(path.join(dir, 'public/textures'), { recursive: true });
  await sharp(tex, { raw: { width: TW, height: TH, channels: 3 } }).resize(2048, 1024).jpeg({ quality: 80 }).toFile(path.join(dir, 'public/textures/earth_day_2k.jpg'));
  expect(run()).toMatch(/wrote public\/og\.jpg/);
  const m = await sharp(path.join(dir, 'public/og.jpg')).metadata();
  expect([m.format, m.width, m.height]).toEqual(['jpeg', 1200, 630]);
  expect(fs.statSync(path.join(dir, 'public/og.jpg')).size).toBeLessThan(600_000);
  fs.mkdirSync('docs/evidence/M5', { recursive: true });
  fs.copyFileSync(path.join(dir, 'public/og.jpg'), 'docs/evidence/M5/og-preview-synthetic-texture.jpg'); // layout check only: the real card uses the Blue Marble
});

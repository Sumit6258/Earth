import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { parseNsidcMonthly, pickNsidcFile, parseWorldBank } from '../../scripts/data/series-sources.mjs';
import { seriesAt, seriesLine, seriesChart, type SeriesData } from '../../src/data/series';
const run = promisify(execFile);

test('U-27 source parsers: NSIDC rows by header name, newest file chosen from a listing, World Bank nulls dropped @M8', () => {
  expect(parseNsidcMonthly(fs.readFileSync('tests/fixtures/N_09_extent.sample.csv', 'utf8'))).toEqual([{ year: 1979, value: 7.05 }, { year: 1980, value: 7.67 }, { year: 2012, value: 3.57 }, { year: 2025, value: 4.6 }]); // -9999 is dropped
  expect(parseNsidcMonthly('region, year, extent\nN, 2001, 6.5\n')).toEqual([]);            // columns are found by name only when 'year' leads: anything else is not trusted
  expect(pickNsidcFile(fs.readFileSync('tests/fixtures/nsidc-index.sample.html', 'utf8'))).toBe('N_09_extent_v4.0.csv');
  expect(pickNsidcFile('<a href="N_09_extent_v3.0.csv">x</a>')).toBe('N_09_extent_v3.0.csv');
  expect(pickNsidcFile('<html>nothing</html>')).toBeNull();
  const wb = [{ page: 1 }, [{ date: '2021', value: 40_600_000 }, { date: '2020', value: null }, { date: '1990', value: 41_280_000 }, { date: 'x', value: 1 }]];
  expect(parseWorldBank(wb)).toEqual([{ year: 1990, value: 41_280_000 }, { year: 2021, value: 40_600_000 }]);
  expect(parseWorldBank([{ message: [{ id: '120', value: 'Invalid format' }] }])).toEqual([]);
  expect(parseWorldBank(null)).toEqual([]);
});

const ice: SeriesData = { id: 'seaice', title: 't', label: 'Arctic sea ice in September', unit: 'million km²', decimals: 2, extreme: 'min', note: 'n', years: [1979, 1980, 2012, 2013], values: [7.05, 7.67, 3.57, 5.35], retrievedAt: 'x', source: { name: 's', url: 'u', citation: 'c', license: 'l' } };

test('U-28 a year-by-year record: honest readings, no spoilers, sentences built from the numbers only @M8', () => {
  expect(seriesAt(ice, 1970)).toEqual({ kind: 'none', reason: 'No measurements before 1979.' });
  expect(seriesAt(ice, 2030)).toEqual({ kind: 'none', reason: 'The latest year in this record is 2013.' });
  expect(seriesAt(ice, 1990)).toEqual({ kind: 'none', reason: 'This record has no value for 1990.' });
  const r = seriesAt(ice, 2012);
  expect(r.kind === 'observed' && [r.value, r.sinceFirst.toFixed(2), r.record]).toEqual([3.57, '-3.48', { year: 2012, value: 3.57 }]);
  const early = seriesAt(ice, 1980);
  expect(early.kind === 'observed' && early.record).toEqual({ year: 1979, value: 7.05 });            // the record up to that year: 2012 is not mentioned yet
  expect(seriesLine(ice, 1979)).toBe('1979: Arctic sea ice in September: 7.05 million km², the first year of the record. The lowest so far.');
  expect(seriesLine(ice, 2012)).toBe('2012: Arctic sea ice in September: 3.57 million km², −3.48 million km² since 1979. The lowest so far.');
  expect(seriesLine(ice, 2013)).toBe('2013: Arctic sea ice in September: 5.35 million km², −1.70 million km² since 1979. Lowest so far: 2012 (3.57 million km²).');
  expect(seriesLine(ice, 1990)).toBe('1990: This record has no value for 1990.');
  expect(seriesLine({ ...ice, extreme: null }, 2013)).not.toMatch(/so far/);
  const c = seriesChart(ice, 296, 84);
  expect(c.path.startsWith('M')).toBe(true); expect(c.path.split('L').length).toBe(4);
  expect(c.y(7.67)).toBeLessThan(c.y(3.57)); expect(c.x(2013)).toBeGreaterThan(c.x(1979));       // bigger is higher on screen, later is further right
  expect(c.y(3.57)).toBeLessThan(84); expect(c.y(7.67)).toBeGreaterThan(0);
});

async function runSeries(serve: { nsidc?: 'ok' | 'nolist' | 'short' | 'down'; wb?: 'ok' | 'error' | 'down' }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ser-'));
  fs.mkdirSync(path.join(dir, 'public/data'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'public/data/manifest.json'), JSON.stringify({ generatedAt: 'x', textures: [] }));
  const rows = (n: number) => 'year, mo, data-type, region, extent, area\n' + Array.from({ length: n }, (_, i) => ` ${1979 + i},  9, Goddard, N, ${(7 - i * 0.05).toFixed(2)}, 4.0`).join('\n');
  const server = http.createServer((req: { url?: string }, res: { writeHead(c: number): void; end(b?: unknown): void }) => {
    const u = req.url ?? '';
    if (u === '/nsidc/' && serve.nsidc === 'ok') { res.writeHead(200); res.end(fs.readFileSync('tests/fixtures/nsidc-index.sample.html')); return; }
    if (u === '/nsidc/N_09_extent_v4.0.csv' && (serve.nsidc === 'ok' || serve.nsidc === 'nolist')) { res.writeHead(200); res.end(rows(47)); return; }
    if (u === '/nsidc/N_09_extent_v4.0.csv' && serve.nsidc === 'short') { res.writeHead(200); res.end(rows(5)); return; }
    if (u.startsWith('/wb/country/WLD/indicator/AG.LND.FRST.K2') && serve.wb === 'ok') { res.writeHead(200); res.end(JSON.stringify([{ page: 1 }, Array.from({ length: 32 }, (_, i) => ({ date: String(2021 - i), value: 40_600_000 + i * 40_000 })).concat([{ date: '2022', value: null as unknown as number }])])); return; }
    if (u.startsWith('/wb/') && serve.wb === 'error') { res.writeHead(200); res.end(JSON.stringify([{ message: [{ id: '175', value: 'The indicator was not found.' }] }])); return; }
    res.writeHead(404); res.end();
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port;
  try { await run('node', [path.resolve('scripts/data/build-series.mjs')], { cwd: dir, env: { ...process.env, NSIDC_BASE: `http://127.0.0.1:${port}/nsidc/`, WB_BASE: `http://127.0.0.1:${port}/wb` } }); } finally { server.close(); }
  const rd = (f: string) => fs.existsSync(path.join(dir, f)) ? JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) : null;
  return { man: rd('public/data/manifest.json'), ice: rd('public/data/series-seaice.json'), forest: rd('public/data/series-forest.json') };
}

test('U-29 series pipeline: each source is independent, versions are discovered, and every failure is explained @M8', async () => {
  const a = await runSeries({ nsidc: 'ok', wb: 'ok' });
  expect(a.ice.years.length).toBe(47); expect(a.ice.source.file).toMatch(/N_09_extent_v4\.0\.csv$/);       // the newest file in the listing, not a hard-coded name
  expect(a.forest.years[0]).toBe(1990); expect(a.forest.years.at(-1)).toBe(2021); expect(a.forest.unit).toBe('million km²');
  expect(a.forest.values[0]).toBeCloseTo(41.84, 2);   // the mock's 1990 value is 41,840,000 km²                                                      // km² became million km²
  expect(a.man.datasets.map((d: { id: string }) => d.id).sort()).toEqual(['series-forest', 'series-seaice']);
  expect(a.man.unavailable ?? {}).toEqual({});
  const b = await runSeries({ nsidc: 'nolist', wb: 'down' });                                           // listing unavailable: the usual file names are tried; one source failing leaves the other
  expect(b.ice.years.length).toBe(47); expect(b.forest).toBeNull(); expect(b.man.unavailable.forest).toMatch(/HTTP 404/);
  const c = await runSeries({ nsidc: 'short', wb: 'error' });                                           // a file whose format changed, and an API error: both reported, neither invented
  expect(c.ice).toBeNull(); expect(c.man.unavailable.seaice).toMatch(/only 5 usable rows|HTTP 404/);
  expect(c.forest).toBeNull(); expect(c.man.unavailable.forest).toMatch(/only 0 years/);
  const d = await runSeries({ nsidc: 'down', wb: 'down' });
  expect(d.ice).toBeNull(); expect(d.forest).toBeNull(); expect(Object.keys(d.man.unavailable).sort()).toEqual(['forest', 'seaice']);
});

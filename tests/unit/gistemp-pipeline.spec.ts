import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
import { parseGlobalMeans } from '../../scripts/data/gistemp-global.mjs';

test('U-25 NASA global-mean table: the real layout parses, gaps and repeated headers are skipped @M7', () => {
  const rows = parseGlobalMeans(fs.readFileSync('tests/fixtures/GLB.Ts+dSST.sample.csv', 'utf8'));
  expect(rows).toEqual([{ year: 1880, anomaly: -0.16 }, { year: 1881, anomaly: -0.09 }, { year: 1882, anomaly: -0.11 }, { year: 2023, anomaly: 1.17 }, { year: 2024, anomaly: 1.28 }]); // 2025 has no annual mean yet
  expect(parseGlobalMeans('Year,Jan,J-D\r\n1990,.1,.33\r\n1991,.2,***\r\nnot a row\r\n')).toEqual([{ year: 1990, anomaly: 0.33 }]);   // column found by name; CRLF; junk ignored
  expect(parseGlobalMeans('')).toEqual([]);
});

const csv = () => { let s = 'Land-Ocean: Global Means\n\nYear,Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec,J-D,D-N,DJF,MAM,JJA,SON\n'; for (let y = 1880; y <= 2024; y++) s += `${y},0,0,0,0,0,0,0,0,0,0,0,0,${((y - 1950) / 100).toFixed(2).replace(/^(-?)0\./, '$1.')},***,***,0,0,0\n`; return s; };
const NC4 = Buffer.concat([Buffer.from('\x89HDF\r\n\x1a\n', 'latin1'), Buffer.alloc(2_000_000)]);

async function runPipeline(serve: { csv?: boolean; grid?: Buffer | null }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gis-'));
  fs.mkdirSync(path.join(dir, 'public/data'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'public/data/manifest.json'), JSON.stringify({ generatedAt: 'x', textures: [] }));
  const server = http.createServer((req: { url?: string }, res: { writeHead(c: number): void; end(b?: unknown): void }) => {
    if (req.url === '/GLB.csv' && serve.csv) { res.writeHead(200); res.end(csv()); return; }
    if (req.url === '/grid.nc.gz' && serve.grid) { res.writeHead(200); res.end(serve.grid); return; }
    res.writeHead(404); res.end();
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port;
  let out = '';
  try {
    // async on purpose: a synchronous child would block this process, and with it the mock server the child is downloading from
    out = (await run('node', [path.resolve('scripts/data/build-gistemp.mjs')], { cwd: dir, encoding: 'utf8', env: { ...process.env, GISS_URL: `http://127.0.0.1:${port}/grid.nc.gz`, GISS_GLOBAL_URL: `http://127.0.0.1:${port}/GLB.csv` } })).stdout;
  } finally { server.close(); }
  const rd = (f: string) => fs.existsSync(path.join(dir, f)) ? fs.readFileSync(path.join(dir, f)) : null;
  const man = JSON.parse(rd('public/data/manifest.json')!.toString());
  const metaRaw = rd('public/data/gistemp-annual.json');
  return { out, man, meta: metaRaw ? JSON.parse(metaRaw.toString()) : null, bin: rd('public/data/gistemp-annual.bin') };
}
const grid = fs.readFileSync('tests/fixtures/grid-60y-mini.nc.gz');

test('U-26 temperature pipeline: official means plus the map; the map failing costs only the map; nothing available says why @M7', async () => {
  // both sources fine: NASA's published numbers win, the map is there
  const a = await runPipeline({ csv: true, grid });
  expect(a.meta.hasGrid).toBe(true);
  expect(a.bin!.length).toBe(60 * 6 * 12);
  expect(a.meta.years[0]).toBe(1960);
  expect(a.meta.global.find((x: { year: number }) => x.year === 1990).anomaly).toBe(0.4);   // the table's value, not the grid's own mean
  expect(a.meta.globalNote).toMatch(/NASA's published global mean/);
  expect(a.man.unavailable ?? {}).toEqual({});
  // the map cannot be read (an HDF5 / NetCDF-4 file, the format I could not rule out): the numbers still come through
  const b = await runPipeline({ csv: true, grid: NC4 });
  expect(b.meta.hasGrid).toBe(false); expect(b.bin).toBeNull();
  expect(b.meta.years[0]).toBe(1880); expect(b.meta.years.at(-1)).toBe(2024);
  expect(b.meta.gridNote).toMatch(/NetCDF-4/);
  expect(b.man.unavailable.temperature_map).toMatch(/NetCDF-4/);
  expect(b.man.datasets.find((d: { id: string }) => d.id === 'gistemp-annual').title).toMatch(/global mean only/);
  // the map download is missing altogether
  const c = await runPipeline({ csv: true, grid: null });
  expect(c.meta.hasGrid).toBe(false); expect(c.man.unavailable.temperature_map).toMatch(/could not download/);
  // the table is missing but the map is fine: the grid's own mean is used, and it says so
  const d = await runPipeline({ csv: false, grid });
  expect(d.meta.hasGrid).toBe(true); expect(d.meta.globalNote).toMatch(/Area-weighted/);
  // neither: unavailable, with both reasons
  const e = await runPipeline({ csv: false, grid: null });
  expect(e.meta).toBeNull(); expect(e.man.unavailable.temperature).toMatch(/GLB\.csv.*grid\.nc\.gz|GLB\.csv[\s\S]*grid/);
});

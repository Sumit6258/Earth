import { test, expect } from '@playwright/test';
import { AR6 } from '../../scripts/data/ar6-table.mjs';
import { scenarioReading, futureLine, periodOf, chartGeometry, featured, type Ar6Data } from '../../src/data/ar6';

const d = { ...AR6, retrievedAt: 'x' } as unknown as Ar6Data;

// A second, independent transcription of IPCC AR6 WGI SPM Table SPM.1, typed straight from the SPM text:
// [near best, near low-high, mid best, mid low-high, long best, long low-high]
const SPM: Record<string, string> = {
  ssp119: '1.5 1.2 1.7 1.6 1.2 2.0 1.4 1.0 1.8', ssp126: '1.5 1.2 1.8 1.7 1.3 2.2 1.8 1.3 2.4', ssp245: '1.5 1.2 1.8 2.0 1.6 2.5 2.7 2.1 3.5',
  ssp370: '1.5 1.2 1.8 2.1 1.7 2.6 3.6 2.8 4.6', ssp585: '1.6 1.3 1.9 2.4 1.9 3.0 4.4 3.3 5.7',
};

test('U-19 scenario table equals the published SPM table, and is internally consistent @M4', () => {
  for (const s of AR6.scenarios) {
    const n = SPM[s.id].split(' ').map(Number), ids = ['2021-2040', '2041-2060', '2081-2100'];
    ids.forEach((p, i) => expect([s.temperature[p].best, s.temperature[p].low, s.temperature[p].high], `${s.label} ${p}`).toEqual(n.slice(i * 3, i * 3 + 3)));
    for (const p of ids) { const r = s.temperature[p]; expect(r.low).toBeLessThanOrEqual(r.best); expect(r.best).toBeLessThanOrEqual(r.high); }
  }
  const long = AR6.scenarios.map((s) => s.temperature['2081-2100'].best);
  expect([...long].sort((a, b) => a - b)).toEqual([1.4, 1.8, 2.7, 3.6, 4.4]);          // more emissions, more warming, by the end of the century
  expect(AR6.scenarios.map((s) => s.id)).toEqual(['ssp119', 'ssp126', 'ssp245', 'ssp370', 'ssp585']);
  expect(AR6.scenarios.filter((s) => s.featured).map((s) => s.label)).toEqual(['SSP1-1.9', 'SSP2-4.5', 'SSP5-8.5']);
  // section B.5.3: likely sea level rise by 2100 vs 1995-2014; SSP3-7.0 is not stated there, so it must stay empty
  const sea = Object.fromEntries(AR6.scenarios.map((s) => [s.id, s.seaLevel2100 && [s.seaLevel2100.low, s.seaLevel2100.high]]));
  expect(sea).toEqual({ ssp119: [0.28, 0.55], ssp126: [0.32, 0.62], ssp245: [0.44, 0.76], ssp370: null, ssp585: [0.63, 1.01] });
  expect(AR6.notes.join(' ')).toMatch(/1951–1980/);   // the baseline mismatch with the temperature map is stated
});

test('U-20 reading a year: periods, honest gaps, and sentences from the table only @M4', () => {
  expect(periodOf(d, 2030)?.id).toBe('2021-2040');
  expect(periodOf(d, 2070)).toBeNull();
  const r = scenarioReading(d, 2090);
  expect(r.kind === 'projection' && r.rows.map((x) => [x.label, x.range.best])).toEqual([['SSP1-1.9', 1.4], ['SSP2-4.5', 2.7], ['SSP5-8.5', 4.4]]);
  const gap = scenarioReading(d, 2070), early = scenarioReading(d, 2000), late = scenarioReading(d, 2101);
  expect(gap.kind === 'none' && gap.reason).toBe('The summary table gives 2041–2060 and 2081–2100, with no value for 2061–2080.');
  expect(early.kind === 'none' && early.reason).toMatch(/starts with 2021–2040/);
  expect(late.kind === 'none' && late.reason).toMatch(/end in 2100/);
  expect(futureLine(d, 2050)).toBe('2041–2060: SSP1-1.9 +1.6 °C (1.2 to 2.0), SSP2-4.5 +2.0 °C (1.6 to 2.5), SSP5-8.5 +2.4 °C (1.9 to 3.0). Best estimate and very likely range, against 1850–1900.');
  expect(futureLine(d, 2090)).toContain('SSP5-8.5 +4.4 °C (3.3 to 5.7)');
  expect(futureLine(d, 2090)).toContain('0.63 to 1.01 m (SSP5-8.5) higher than in 1995–2014');
  expect(futureLine(d, 2050)).not.toContain('sea level');                       // sea level is stated only for 2100
  expect(futureLine(d, 2070)).toContain('no value for 2061–2080');
});

test('U-21 chart geometry: nine marks, hotter is higher, all inside the plot @M4', () => {
  const g = chartGeometry(d, 300, 120);
  expect(g.marks.length).toBe(9);
  expect(g.groups.length).toBe(3);
  for (const m of g.marks) { expect(m.yLow).toBeGreaterThanOrEqual(m.yBest); expect(m.yBest).toBeGreaterThanOrEqual(m.yHigh); expect(m.x).toBeGreaterThan(0); expect(m.x).toBeLessThan(300); expect(m.yHigh).toBeGreaterThanOrEqual(0); expect(m.yLow).toBeLessThanOrEqual(120); }
  const long = g.marks.filter((m) => m.period === '2081-2100');
  expect(long[2].yBest).toBeLessThan(long[1].yBest); expect(long[1].yBest).toBeLessThan(long[0].yBest);   // SSP5-8.5 above SSP2-4.5 above SSP1-1.9
  expect(g.y(0)).toBeGreaterThan(g.y(6));
  expect(featured(d).length).toBe(3);
});

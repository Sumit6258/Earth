import { test, expect } from '@playwright/test';
import { poseAt, yearAt, activeChapter, localProgress, warmingLine, co2Line, TRAVEL, type Chapter } from '../../src/story/chapters';

const chapters: Chapter[] = [
  { id: 'living-planet', cam: { lon: 20, lat: 15, alt: 14e6 } },
  { id: 'warming-world', cam: { lon: 20, lat: 20, alt: 9.5e6 }, years: 'temperature', layer: 'temperature' },
  { id: 'the-air', cam: { lon: -155.58, lat: 19.54, alt: 2.6e6 }, years: 'co2' },
  { id: 'a-choice', cam: { lon: 20, lat: 15, alt: 14e6 }, ending: true },
];

test('U-16 story camera: continuous across chapters, flies in then holds, comes home @M2', () => {
  expect(poseAt(chapters, 0, 0).alt).toBe(14e6);
  for (let i = 1; i < chapters.length; i++) {
    const start = poseAt(chapters, i, 0), prevEnd = poseAt(chapters, i - 1, 1);
    expect(start.lon).toBeCloseTo(prevEnd.lon, 9); expect(start.lat).toBeCloseTo(prevEnd.lat, 9); expect(start.alt).toBeCloseTo(prevEnd.alt, 3); // no jump at the seam
    const hold = poseAt(chapters, i, TRAVEL), later = poseAt(chapters, i, 0.9);
    expect(hold.alt).toBeCloseTo(chapters[i].cam.alt, 3); expect(later.lon).toBeCloseTo(chapters[i].cam.lon, 9); // arrived and holding
  }
  const mid = poseAt(chapters, 2, TRAVEL / 2);
  expect(mid.alt).toBeGreaterThan(2.6e6); expect(mid.alt).toBeLessThan(9.5e6);                   // between the two views
  expect(poseAt(chapters, 3, 1).alt).toBeCloseTo(14e6, 0);                                       // the story ends on the whole Earth (log-space maths: float noise only)
});

test('U-17 scroll maths: active chapter, local progress, whole-number years that hold at both ends @M2', () => {
  const tops = [0, 1000, 3000, 5000];
  expect(activeChapter(tops, 0, 800)).toBe(0);
  expect(activeChapter(tops, 600, 800)).toBe(1);   // 600 + 480 >= 1000
  expect(activeChapter(tops, 2600, 800)).toBe(2);
  expect(activeChapter(tops, 99999, 800)).toBe(3);
  expect(localProgress(1000, 2000, 1000, 800)).toBe(0);
  expect(localProgress(1000, 2000, 2200, 800)).toBe(1);
  expect(localProgress(1000, 2000, 1600, 800)).toBeCloseTo(0.5, 9);
  expect(localProgress(1000, 2000, 0, 800)).toBe(0);   // clamped before the chapter
  expect(yearAt(0, 1880, 2025)).toBe(1880); expect(yearAt(0.12, 1880, 2025)).toBe(1880);
  expect(yearAt(0.88, 1880, 2025)).toBe(2025); expect(yearAt(1, 1880, 2025)).toBe(2025);
  const ys = Array.from({ length: 101 }, (_, k) => yearAt(k / 100, 1959, 2025));
  expect(ys.every((y, k) => Number.isInteger(y) && (k === 0 || y >= ys[k - 1]))).toBe(true);   // monotone, whole years
});

test('U-18 story sentences come from the data and admit what is missing @M2', () => {
  const g = [{ year: 1880, anomaly: -0.2 }, { year: 1998, anomaly: 0.35 }, { year: 2023, anomaly: 1.17 }, { year: 2024, anomaly: null }];
  expect(warmingLine(g, 1998)).toBe('1998: +0.35 °C against 1951–1980, the mean of the grid cells that have data. Warmest year in this record: 2023 (+1.17 °C).');
  expect(warmingLine(g, 1880)).toContain('−0.20 °C');
  expect(warmingLine(g, 2024)).toBe('2024: no global mean for this year.');
  expect(warmingLine(g, 1700)).toContain('no global mean');
  const c = [{ year: 1959, ppm: 315.98 }, { year: 2024, ppm: 424.61 }];
  expect(co2Line(c, 1959)).toContain('first full year');
  expect(co2Line(c, 2024)).toBe('2024: 424.61 ppm at Mauna Loa, +108.6 ppm since 1959.');
  expect(co2Line(c, 1990)).toBe('1990: no measurement.');
});

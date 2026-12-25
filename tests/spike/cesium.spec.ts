import { test, expect } from '@playwright/test';
import { attachGates, recordGibs, gibsOk, pixelStats, thumbDiff, shot, saveJson } from '../helpers';

type Rect = { level: number; x: number; y: number; west: number; south: number; east: number; north: number };
type Hook = { ready: Promise<void>; stage(): { cesium: { tilesLoaded: boolean; ellipsoid: string; frames: number; imagery: { id: string; time?: string }[] } }; setDate(iso: string): Promise<void>; tileRects(l: number[][]): Rect[] };

async function open(page: import('@playwright/test').Page, query = '') {
  const gate = attachGates(page);
  await page.goto(`/cesium.html?test=1${query ? `&${query}` : ''}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!(window as unknown as { __EARTH__?: unknown }).__EARTH__, null, { timeout: 90_000 });
  await page.evaluate(() => (window as unknown as { __EARTH__: Hook }).__EARTH__.ready);
  return gate;
}

test('S-01 Cesium draws real NASA GIBS imagery on a WGS84 globe, loaded lazily @M2', async ({ page }, info) => {
  const gibs = recordGibs(page);
  const gate = await open(page);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __EARTH__: Hook }).__EARTH__.stage().cesium.tilesLoaded), { timeout: 150_000, intervals: [2000] }).toBe(true);
  const s = await page.evaluate(() => (window as unknown as { __EARTH__: Hook }).__EARTH__.stage());
  expect(s.cesium.ellipsoid).toMatch(/6378137/);
  expect(s.cesium.imagery.some((i) => i.id === 'BlueMarble_ShadedRelief_Bathymetry')).toBe(true);
  const ok = gibsOk(gibs);
  expect(ok.length, 'real tiles from gibs.earthdata.nasa.gov').toBeGreaterThan(4);
  expect((await pixelStats(page)).std).toBeGreaterThan(15);
  saveJson(info, 'S-01-gibs-requests', { total: gibs.length, ok: ok.length, sample: ok.slice(0, 8) });
  await shot(page, info, 'S-01-cesium-gibs');
  expect(gate.errors()).toEqual([]);
});

test('S-02 Cesium tiling scheme reproduces GIBS EPSG:4326 tile bounds for levels 0 to 8 @M2', async ({ page }) => {
  await open(page);
  const list = [[0, 0, 0], [0, 1, 0], [1, 0, 0], [1, 2, 1], [2, 4, 2], [3, 9, 4], [4, 17, 9], [5, 5, 5], [6, 40, 20], [7, 100, 60], [8, 300, 120]];
  const rects = await page.evaluate((l) => (window as unknown as { __EARTH__: Hook }).__EARTH__.tileRects(l), list);
  for (const r of rects) {
    const span = 288 / 2 ** r.level;
    const exp = { west: -180 + r.x * span, east: -180 + (r.x + 1) * span, north: 90 - r.y * span, south: 90 - (r.y + 1) * span };
    for (const k of ['west', 'east', 'north', 'south'] as const) expect(Math.abs(r[k] - exp[k]), `level ${r.level} tile ${r.x},${r.y} ${k}`).toBeLessThan(1e-7);
  }
});

test('S-03 the date control requests exactly that day of MODIS imagery @M2', async ({ page }, info) => {
  const gibs = recordGibs(page);
  const gate = await open(page);
  await page.evaluate(() => (window as unknown as { __EARTH__: Hook }).__EARTH__.setDate('2023-07-01'));
  await expect.poll(() => gibs.some((r) => r.url.includes('/2023-07-01/') && r.status === 200 && /^image\//.test(r.contentType)), { timeout: 120_000 }).toBe(true);
  const s = await page.evaluate(() => (window as unknown as { __EARTH__: Hook }).__EARTH__.stage());
  expect(s.cesium.imagery.find((i) => i.id === 'MODIS_Terra_CorrectedReflectance_TrueColor')?.time).toBe('2023-07-01');
  await page.waitForTimeout(3000);
  await shot(page, info, 'S-03-modis-2023-07-01');
  expect(gate.errors()).toEqual([]);
});

type Rig = { lon: number; lat: number; alt: number };
type Story = { chapter: string; progress: number; mode: string; engine: string; triggers: number; scrubbed: number };
const hook = (page: import('@playwright/test').Page) => ({
  story: () => page.evaluate(() => (window as unknown as { __EARTH__: { story(): unknown } }).__EARTH__.story() as Story),
  rig: () => page.evaluate(() => (window as unknown as { __EARTH__: { rig(): unknown } }).__EARTH__.rig() as Rig),
});
async function openStory(page: import('@playwright/test').Page) {
  await page.goto('/?test=1&q=performance', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!(window as unknown as { __EARTH__?: unknown }).__EARTH__, null, { timeout: 60_000 });
  await page.evaluate(() => (window as unknown as { __EARTH__: { ready: Promise<void> } }).__EARTH__.ready);
  await expect.poll(async () => (await hook(page).story())?.chapter, { timeout: 30_000 }).toBe('living-planet');
}

test('S-04 Explore begins the story, and the Cesium link carries the exact current view @M2', async ({ page }) => {
  const gate = attachGates(page);
  await openStory(page);
  await page.getByTestId('explore').click();
  await expect.poll(async () => (await hook(page).story()).chapter, { timeout: 30_000 }).toBe('warming-world');
  await expect.poll(async () => (await hook(page).rig()).alt, { timeout: 30_000 }).toBeLessThan(9_700_000);   // flown in from the opening view (14,000 km) to the chapter's
  const r = await hook(page).rig();
  await expect.poll(async () => Number(new URL((await page.getByTestId('zoom').getAttribute('href'))!, 'http://x/').searchParams.get('alt')), { timeout: 10_000 }).toBeGreaterThan(r.alt * 0.97);
  const u = new URL((await page.getByTestId('zoom').getAttribute('href'))!, 'http://x/');
  expect(u.pathname.endsWith('cesium.html')).toBe(true);
  expect(u.searchParams.get('view')).toBe('cesium');
  expect(Number.isFinite(Number(u.searchParams.get('lat')))).toBe(true);
  expect(gate.errors()).toEqual([]);
});

test('S-05 scrolling plays the story: the camera flies between chapters, the record plays year by year, the ending appears, nothing is hijacked @M2', async ({ page }, info) => {
  const gate = attachGates(page);
  await openStory(page);
  const st0 = await hook(page).story();
  if (process.env.STORY_ENGINE === 'native') expect(st0.engine).toBe('native');
  else { expect(st0.engine, 'GSAP must be running the story').toBe('gsap'); expect(st0.scrubbed, 'at least three scrubbed ScrollTrigger scenes').toBeGreaterThanOrEqual(3); }
  await page.evaluate(() => { (window as unknown as { __prevented: number }).__prevented = 0; addEventListener('wheel', (e) => { if (e.defaultPrevented) (window as unknown as { __prevented: number }).__prevented++; }, { passive: true }); });
  const alt0 = (await hook(page).rig()).alt;
  const seen: string[] = [], years: number[] = [];
  let checkedAir = false, checkedTemp = false, checkedFuture = false, checkedIce = false, checkedForest = false, checkedOcean = false;
  for (let k = 0; k < 900; k++) {
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(35);
    const s = await hook(page).story();
    if (seen.at(-1) !== s.chapter) { seen.push(s.chapter); await shot(page, info, `S-05-${s.chapter}`); }
    if (s.chapter === 'warming-world') {
      const y = Number(await page.getByTestId('timeline-year').textContent());
      if (years.at(-1) !== y) years.push(y);
      if (!checkedTemp && s.progress > 0.45) {
        checkedTemp = true;
        const tp = page.getByTestId('temp-panel');
        await expect(tp).toHaveAttribute('data-frame-year', String(y));   // the globe is being handed this year's map
        expect(Number(await tp.getAttribute('data-frame-cells'))).toBeGreaterThan(1000);
      }
    }
    if (s.chapter === 'the-air' && !checkedAir && s.progress > 0.5) {
      checkedAir = true;
      const r = await hook(page).rig();
      expect(Math.abs(r.lon - -155.58)).toBeLessThan(0.5); expect(Math.abs(r.lat - 19.54)).toBeLessThan(0.5); expect(r.alt).toBeLessThan(2_700_000);
      await expect(page.locator('#story section[data-chapter="the-air"] [data-story-line]')).toContainText(/ppm at Mauna Loa/);
    }
    if (s.chapter === 'frozen-frontier' && !checkedIce && s.progress > 0.9) {
      checkedIce = true;
      const r = await hook(page).rig();
      expect(r.lat).toBeGreaterThan(75); expect(r.alt).toBeLessThan(6_000_000);                     // over the Arctic
      await expect(page.locator('#story section[data-chapter="frozen-frontier"] [data-story-line]')).toContainText(/Arctic sea ice in September: [\d.]+ million km²/);
      await expect(page.getByTestId('series-panel-seaice')).toBeVisible();
    }
    if (s.chapter === 'under-the-ocean' && !checkedOcean && s.progress > 0.9) {
      checkedOcean = true;
      const r = await hook(page).rig();
      expect(Math.abs(r.lon - -150)).toBeLessThan(0.5); expect(r.alt).toBeGreaterThan(11_000_000);   // over the Pacific, high enough to see the ocean whole
      await expect(page.locator('#story section[data-chapter="under-the-ocean"] [data-story-line]')).toContainText(/Global sea surface temperature: [+−][\d.]+ °C against 1961–1990/);
      await expect(page.getByTestId('series-panel-ocean')).toBeVisible();
    }
    if (s.chapter === 'vanishing-green' && !checkedForest && s.progress > 0.9) {
      checkedForest = true;
      await expect(page.locator('#story section[data-chapter="vanishing-green"] [data-story-line]')).toContainText(/World forest area: [\d.]+ million km²/);
      await expect(page.getByTestId('series-panel-forest')).toBeVisible();
    }
    if (s.chapter === 'future' && !checkedFuture && s.progress > 0.85) {
      checkedFuture = true;
      await expect(page.getByTestId('timeline'), 'past the last observation the timeline must look like a projection').toHaveAttribute('data-kind', 'projection');
      await expect(page.locator('#story section[data-chapter="future"] [data-story-line]')).toContainText(/SSP2-4\.5 \+2\.7 °C/);
      await expect(page.locator('#story section[data-chapter="future"] [data-story-line]')).toContainText(/sea level/);
      await expect(page.getByTestId('future-panel')).toBeVisible();
    }
    if (s.chapter === 'choice' && s.progress > 0.6) break;
  }
  expect(seen).toEqual(['living-planet', 'warming-world', 'the-air', 'vanishing-green', 'under-the-ocean', 'frozen-frontier', 'future', 'choice']);
  expect(checkedTemp && checkedAir && checkedIce && checkedForest && checkedOcean && checkedFuture).toBe(true);
  expect(years.length, 'the year must actually play through the record').toBeGreaterThan(15);
  expect(years[0], 'the record starts at its first year').toBeLessThan(1900);
  expect(years[years.length - 1], 'and runs to its last').toBeGreaterThan(2015);
  expect(years.every((y, i) => i === 0 || y >= years[i - 1]), 'years only ever go forward while scrolling down').toBe(true);
  await page.waitForTimeout(3000); // the ending fades in
  await expect(page.locator('.ending')).toHaveCSS('opacity', '1');
  await expect(page.locator('.ending')).toContainText('There is no Planet B.');
  await expect(page.locator('.ending')).toContainText('The future is still ours to shape.');
  const end = await hook(page).rig();
  expect(end.alt, 'the story ends on the whole Earth').toBeGreaterThan(alt0 * 0.97);
  expect(await page.evaluate(() => (window as unknown as { __prevented: number }).__prevented), 'no wheel event may be cancelled: the scroll is the visitor\'s').toBe(0);
  await shot(page, info, 'S-05-ending');
  expect(gate.errors()).toEqual([]);
});

test('S-06 the chapter rail jumps, and free exploration hands the camera back and forth @M2', async ({ page }) => {
  const gate = attachGates(page);
  await openStory(page);
  const narrow = (page.viewportSize()?.width ?? 1200) <= 1100;
  if (!narrow) {
    await page.locator('[data-nav="the-air"]').click();
    await expect.poll(async () => (await hook(page).story()).chapter, { timeout: 30_000 }).toBe('the-air');
    await expect(page.locator('[data-nav="the-air"]')).toHaveAttribute('aria-current', 'true');
  } else await page.evaluate(() => document.querySelector('[data-chapter="the-air"]')!.scrollIntoView());
  await expect.poll(async () => (await hook(page).story()).chapter, { timeout: 30_000 }).toBe('the-air');
  await page.getByTestId('mode-toggle').click();
  expect((await hook(page).story()).mode).toBe('explore');
  await expect(page.getByTestId('story')).toBeHidden();
  await expect(page.getByTestId('timeline-slider')).toBeAttached();
  await page.getByTestId('mode-toggle').click();
  expect((await hook(page).story()).mode).toBe('story');
  await expect.poll(async () => (await hook(page).story()).chapter, { timeout: 10_000 }).toBe('the-air');
  expect(gate.errors()).toEqual([]);
});

test('S-07 a share link restores the explored state in a fresh browser context @M5', async ({ page, browser }, info) => {
  const gate = attachGates(page);
  await page.goto('/?test=1&q=performance', { waitUntil: 'domcontentloaded' });
  await openPanels(page);
  await page.getByTestId('timeline-slider').fill('1990');
  await page.getByTestId('temp-panel').getByTestId('temp-on').check();
  await page.getByTestId('future-panel').getByLabel('SSP5-8.5').check();
  await page.getByTestId('share').click();
  const url = await page.getByTestId('share-url').inputValue();
  const u = new URL(url);
  expect(u.searchParams.get('y')).toBe('1990');
  expect(u.searchParams.get('l')).toBe('temperature');
  expect(u.searchParams.get('s')).toBe('ssp585');
  expect(u.searchParams.get('view')).toBe('three');
  expect(Number.isFinite(Number(u.searchParams.get('lat'))) && Number.isFinite(Number(u.searchParams.get('lon')))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('share-pop')).toBeHidden();
  const ctx = await browser.newContext({ viewport: page.viewportSize() ?? undefined, baseURL: info.project.use.baseURL });
  const p2 = await ctx.newPage();
  const gate2 = attachGates(p2);
  await p2.goto(`${u.pathname}${u.search}&test=1&q=performance`, { waitUntil: 'domcontentloaded' });
  await p2.waitForFunction(() => !!(window as unknown as { __EARTH__?: { story?(): unknown } }).__EARTH__?.story?.(), null, { timeout: 60_000 });
  expect((await hook(p2).story()).mode, 'a free-exploration link opens in free exploration').toBe('explore');
  await expect(p2.getByTestId('timeline-year')).toHaveText('1990');
  await expect(p2.getByTestId('temp-panel').getByTestId('temp-on')).toBeChecked();
  await expect(p2.getByTestId('future-panel')).toHaveAttribute('data-scenario', 'ssp585');
  await expect(p2.getByTestId('mode-toggle')).toHaveText('Back to the story');
  await shot(p2, info, 'S-07-restored');
  await ctx.close();
  expect(gate.errors()).toEqual([]); expect(gate2.errors()).toEqual([]);
});

test('S-08 a story link opens at its chapter; a link with junk in it is ignored, not trusted @M5', async ({ page, browser }, info) => {
  const gate = attachGates(page);
  await openStory(page);
  const clean = await (async () => { await page.getByTestId('share').click(); const v = await page.getByTestId('share-url').inputValue(); await page.keyboard.press('Escape'); return v; })();
  expect(new URL(clean).search, 'the opening needs no parameters').toBe('');
  await page.evaluate(() => document.querySelector('#story section[data-chapter="the-air"]')!.scrollIntoView());
  await expect.poll(async () => (await hook(page).story()).chapter, { timeout: 30_000 }).toBe('the-air');
  await page.getByTestId('share').click();
  const u = new URL(await page.getByTestId('share-url').inputValue());
  expect(u.searchParams.get('c')).toBe('the-air'); expect([...u.searchParams.keys()]).toEqual(['c']);
  const ctx = await browser.newContext({ viewport: page.viewportSize() ?? undefined, baseURL: info.project.use.baseURL });
  const p2 = await ctx.newPage(); const gate2 = attachGates(p2);
  await p2.goto(`${u.pathname}${u.search}&test=1&q=performance`, { waitUntil: 'domcontentloaded' });
  await p2.waitForFunction(() => !!(window as unknown as { __EARTH__?: { story?(): unknown } }).__EARTH__?.story?.(), null, { timeout: 60_000 });
  await expect.poll(async () => (await hook(p2).story()).chapter, { timeout: 30_000 }).toBe('the-air');
  // junk: every value is dropped, the page opens normally, nothing is executed or echoed into the page
  const p3 = await ctx.newPage(); const gate3 = attachGates(p3);
  await p3.goto('/?y=abc&lat=999&c=%3Cscript%3Ewindow.__pwned=1%3C%2Fscript%3E&l=a,b,c,d,e,f,g&s=ssp999&test=1&q=performance', { waitUntil: 'domcontentloaded' });
  await p3.waitForFunction(() => !!(window as unknown as { __EARTH__?: { story?(): unknown } }).__EARTH__?.story?.(), null, { timeout: 60_000 });
  const st = await hook(p3).story();
  expect([st.mode, st.chapter]).toEqual(['story', 'living-planet']);
  expect(await p3.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined();
  await ctx.close();
  expect(gate.errors()).toEqual([]); expect(gate2.errors()).toEqual([]); expect(gate3.errors()).toEqual([]);
});

/** The data panels belong to free exploration (the story shows each one only in its own chapter), so enter it; narrow screens also keep them behind a button. */
async function openPanels(page: import('@playwright/test').Page) {
  await page.waitForFunction(() => !!(window as unknown as { __EARTH__?: { story?(): unknown } }).__EARTH__?.story?.(), null, { timeout: 60_000 });
  if ((await page.evaluate(() => document.documentElement.dataset.mode)) === 'story') await page.getByTestId('mode-toggle').click();
  const toggle = page.getByTestId('panels-toggle');
  if (await toggle.isVisible()) await toggle.click();
  await page.evaluate(() => document.querySelectorAll<HTMLElement>('#panels .fold[aria-expanded="false"]').forEach((b) => b.click()));   // panels start folded in free exploration
}

test('L-01 the CO2 panel follows the shared timeline with real NOAA values, units, source and honest limits @M3', async ({ page }, info) => {
  const gate = attachGates(page);
  await page.goto('/?test=1&q=performance', { waitUntil: 'domcontentloaded' });
  await openPanels(page);
  const co2 = page.getByTestId('co2-panel');
  await expect(co2).toBeVisible();
  await expect(co2.getByTestId('legend-units')).toBeVisible(); // fails, with the reason on screen, if the dataset did not build
  const json = await (await page.request.get('/data/co2-mlo.json')).json() as { annual: { year: number; ppm: number }[] };
  const row = json.annual.find((r) => r.year === 2000)!;
  await page.getByTestId('timeline-slider').fill('2000');
  await expect(co2.getByTestId('observation-date')).toHaveText('2000');
  await expect(co2.locator('#co2-val')).toContainText(row.ppm.toFixed(2));
  expect(await co2.getByTestId('kind-badge').getAttribute('data-kind')).toBe('observed');
  expect(await co2.getByTestId('source-link').getAttribute('href')).toMatch(/^https:\/\/gml\.noaa\.gov/);
  await page.getByTestId('timeline-slider').fill('1900');
  await expect(co2.getByTestId('coverage-note')).toContainText(/before 1959/);
  await expect(co2.getByTestId('kind-badge')).toBeHidden();      // no measurement, so no "observed" label
  await shot(page, info, 'L-01-co2-1900-no-measurement');
  expect(gate.errors()).toEqual([]);
});

test('L-02 the temperature layer follows the shared timeline, hands frames to the globe, and is honest about its limits @M3', async ({ page }, info) => {
  const gate = attachGates(page);
  await page.goto('/?test=1&q=performance', { waitUntil: 'domcontentloaded' });
  await openPanels(page);
  const t = page.getByTestId('temp-panel');
  await expect(t).toBeVisible();
  await expect(t.getByTestId('legend-units')).toBeVisible();
  const meta = await (await page.request.get('/data/gistemp-annual.json')).json() as { years: number[]; global: { year: number; anomaly: number | null }[] };
  const year = meta.years.includes(1990) ? 1990 : meta.years[Math.floor(meta.years.length / 2)];
  await page.getByTestId('timeline-slider').fill(String(year));
  await expect(t.getByTestId('observation-date')).toHaveText(String(year));
  const gm = meta.global.find((x) => x.year === year)!.anomaly!;
  await expect(t.locator('#temp-val')).toContainText(Math.abs(gm).toFixed(2));
  expect(await t.getAttribute('data-frame-year'), 'nothing is sent to the globe until the layer is switched on').toBe('');
  await t.getByTestId('temp-on').check();
  await expect(t).toHaveAttribute('data-frame-year', String(year));
  expect(Number(await t.getAttribute('data-frame-cells'))).toBeGreaterThan(1000);
  await page.getByTestId('timeline-slider').fill(String(year + 1));
  await expect(t).toHaveAttribute('data-frame-year', String(year + 1));
  expect(await t.getByTestId('kind-badge').getAttribute('data-kind')).toBe('observed');
  expect(await t.getByTestId('source-link').getAttribute('href')).toMatch(/^https:\/\/data\.giss\.nasa\.gov/);
  const last = meta.years[meta.years.length - 1], max = Number(await page.getByTestId('timeline-slider').getAttribute('max'));
  if (max > last) {                                              // another dataset reaches later than this one: the gap must be stated, not filled
    await page.getByTestId('timeline-slider').fill(String(last + 1));
    await expect(t.getByTestId('coverage-note')).toContainText(/latest complete year/);
    await expect(t).toHaveAttribute('data-frame-year', '');
  }
  await shot(page, info, 'L-02-temperature-panel');
  expect(gate.errors()).toEqual([]);
});

test("L-02b without a map the temperature layer still gives NASA's global means, and says why there is no map @M7", async ({ page }, info) => {
  test.skip(process.env.EARTH_DATA_MODE !== 'nogrid', 'runs against a build whose 2x2 grid could not be read');
  const gate = attachGates(page);
  await page.goto('/?test=1&q=performance', { waitUntil: 'domcontentloaded' });
  await openPanels(page);
  const t = page.getByTestId('temp-panel');
  await expect(t).toBeVisible();
  await expect(t).toHaveAttribute('data-map', 'no');
  await expect(t.getByTestId('map-unavailable')).toContainText(/map is unavailable/);
  await expect(t.getByTestId('temp-on')).toBeHidden();
  const meta = await (await page.request.get('/data/gistemp-annual.json')).json() as { hasGrid: boolean; years: number[]; global: { year: number; anomaly: number }[] };
  expect(meta.hasGrid).toBe(false);
  expect((await page.request.get('/data/gistemp-annual.bin')).status(), 'no map file is published').toBe(404);
  await page.getByTestId('timeline-slider').fill('1990');
  await expect(t.getByTestId('observation-date')).toHaveText('1990');
  await expect(t.locator('#temp-val')).toContainText(Math.abs(meta.global.find((x) => x.year === 1990)!.anomaly).toFixed(2));
  await expect(t.getByTestId('legend-units')).toContainText(/global mean/);
  expect(await t.getAttribute('data-frame-year')).toBe('');
  expect(await t.getByTestId('source-link').getAttribute('href')).toMatch(/^https:\/\/data\.giss\.nasa\.gov/);
  await shot(page, info, 'L-02b-no-map');
  expect(gate.errors()).toEqual([]);
});

test('L-05 sea ice and forest area: real records as foldable panels, honest outside their years, and each in its own chapter only if its data loaded @M8', async ({ page }, info) => {
  const gate = attachGates(page);
  await page.goto('/?test=1&q=performance', { waitUntil: 'domcontentloaded' });
  await openPanels(page);
  for (const [id, series, firstYear, re] of [['seaice', 'seaice', 1979, /million km²/], ['forest', 'forest', 1990, /million km²/], ['ocean', 'ocean', 1850, /°C/]] as const) {
    const p = page.getByTestId(`series-panel-${id}`);
    await expect(p).toBeVisible();
    const data = await (await page.request.get(`/data/series-${series}.json`)).json() as { years: number[]; values: number[]; decimals: number };
    const y = data.years[Math.floor(data.years.length / 2)];
    await page.getByTestId('timeline-slider').fill(String(y));
    await expect(p.getByTestId('observation-date')).toHaveText(String(y));
    await expect(p.locator('.s-val')).toContainText(data.values[data.years.indexOf(y)].toFixed(data.decimals));
    expect(await p.getByTestId('kind-badge').getAttribute('data-kind')).toBe('observed');
    await expect(p.getByTestId('legend-units')).toContainText(re);
    expect(await p.getByTestId('source-link').getAttribute('href')).toMatch(/^https:\/\//);
    const tmin = Number(await page.getByTestId('timeline-slider').getAttribute('min'));
    if (firstYear - 5 >= tmin) {                                                                    // before the record: say so, claim nothing (the earliest record sets the timeline's start, so it has no 'before')
      await page.getByTestId('timeline-slider').fill(String(firstYear - 5));
      await expect(p.getByTestId('coverage-note')).toContainText(new RegExp(`before ${firstYear}`));
      await expect(p.getByTestId('kind-badge')).toBeHidden();
    }
    await page.getByTestId('timeline-slider').fill(String(data.years.at(-1)! + 1));               // after it
    await expect(p.getByTestId('coverage-note')).toContainText(/latest year in this record/);
  }
  // folding: a folded panel keeps only its title; the title is a real button
  const ice = page.getByTestId('series-panel-seaice'), btn = ice.locator('button.fold');
  await expect(btn).toHaveAttribute('aria-expanded', 'true');
  await btn.click();
  await expect(btn).toHaveAttribute('aria-expanded', 'false');
  await expect(ice.getByTestId('legend-units')).toBeHidden();
  await btn.click();
  await expect(ice.getByTestId('legend-units')).toBeVisible();
  await shot(page, info, 'L-05-series-panels');
  expect(gate.errors()).toEqual([]);
});

test('L-05b a chapter whose data did not load is simply not in the story @M8', async ({ page }) => {
  test.skip(process.env.EARTH_DATA_MODE !== 'noseries', 'runs against a build where the sea-ice and forest sources failed');
  const gate = attachGates(page);
  await page.goto('/?test=1&q=performance', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!(window as unknown as { __EARTH__?: { story?(): unknown } }).__EARTH__?.story?.(), null, { timeout: 60_000 });
  const ids = await page.locator('#story section[data-chapter]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.chapter));
  expect(ids).toEqual(['living-planet', 'warming-world', 'the-air', 'future', 'choice']);       // no empty chapters
  await expect(page.locator('#chapter-rail [data-nav]')).toHaveCount(5);
  await openPanels(page);
  await expect(page.getByTestId('series-panel-seaice').getByTestId('layer-unavailable')).toContainText(/Temporarily unavailable \(/);
  expect(gate.errors()).toEqual([]);
});

test('L-04 the scenarios panel: labelled projection, the IPCC numbers, honest gaps, and the timeline shows where observation ends @M4', async ({ page }, info) => {
  const gate = attachGates(page);
  await page.goto('/?test=1&q=performance', { waitUntil: 'domcontentloaded' });
  await openPanels(page);
  const f = page.getByTestId('future-panel');
  await expect(f).toBeVisible();
  await expect(f.getByTestId('legend-units')).toBeVisible();
  const data = await (await page.request.get('/data/ar6-scenarios.json')).json() as { scenarios: { id: string; label: string; featured: boolean; temperature: Record<string, { best: number }> }[] };
  await page.getByTestId('timeline-slider').fill('2090');
  await expect(f).toHaveAttribute('data-period', '2081-2100');
  for (const s of data.scenarios.filter((x) => x.featured)) await expect(f.locator(`li[data-scenario="${s.id}"]`)).toContainText(`+${s.temperature['2081-2100'].best.toFixed(1)} °C`);
  await expect(f.getByTestId('kind-badge')).toContainText('PROJECTION');
  expect(await f.getByTestId('kind-badge').getAttribute('data-kind')).toBe('projection');
  await expect(page.getByTestId('timeline')).toHaveAttribute('data-kind', 'projection');
  await expect(page.getByTestId('timeline-caption')).toContainText(/Projection/);
  await expect(f).toContainText('1951–1980');                                                    // the baseline mismatch is stated
  await expect(page.getByTestId('temp-panel').getByTestId('coverage-note')).toContainText(/latest complete year/); // the observed layers admit they have nothing for 2090
  await expect(page.getByTestId('co2-panel').getByTestId('coverage-note')).toContainText(/latest complete annual mean/);
  await f.getByLabel('SSP5-8.5').check();
  await expect(f).toHaveAttribute('data-scenario', 'ssp585');
  await page.getByTestId('timeline-slider').fill('2070');
  await expect(f.getByTestId('coverage-note')).toContainText(/no value for 2061–2080/);
  await expect(f.getByTestId('kind-badge')).toBeHidden();
  await page.getByTestId('timeline-slider').fill('2010');
  await expect(page.getByTestId('timeline')).toHaveAttribute('data-kind', 'observed');
  await expect(f.getByTestId('coverage-note')).toContainText(/starts with 2021/);
  expect(await f.getByTestId('source-link').getAttribute('href')).toMatch(/^https:\/\/www\.ipcc\.ch/);
  await page.getByTestId('timeline-slider').fill('2090');
  await shot(page, info, 'L-04-scenarios-2090');
  expect(gate.errors()).toEqual([]);
});

test('L-03 switching the temperature layer on visibly changes the globe @M3', async ({ page }, info) => {
  const gate = attachGates(page);
  await page.goto('/?test=1&q=performance', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!(window as unknown as { __EARTH__?: unknown }).__EARTH__, null, { timeout: 60_000 });
  await page.evaluate(() => (window as unknown as { __EARTH__: { ready: Promise<void> } }).__EARTH__.ready);
  await openPanels(page);
  await expect(page.getByTestId('temp-panel').getByTestId('legend-units')).toBeVisible();
  const vp = page.viewportSize()!, clip = { x: Math.round(vp.width * 0.3), y: Math.round(vp.height * 0.15), width: Math.round(vp.width * 0.4), height: Math.round(vp.height * 0.7) };
  await page.waitForTimeout(1500);
  const off = await pixelStats(page, clip);
  await page.getByTestId('temp-panel').getByTestId('temp-on').check();
  await page.waitForTimeout(2500); // the overlay fades in
  const on = await pixelStats(page, clip);
  expect(thumbDiff(off.thumb, on.thumb), 'the anomaly map must change what the globe looks like').toBeGreaterThan(0.004);
  await shot(page, info, 'L-03-temperature-on-globe');
  expect(gate.errors()).toEqual([]);
});

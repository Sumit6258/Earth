import { test, expect, type Page } from '@playwright/test';
import { attachGates, shot } from './helpers';

type E = { story(): { chapter: string; mode: string } | undefined; motion(): { reduced: boolean; maxTransitionMs: number } };
const earth = (p: Page) => p.waitForFunction(() => !!(window as unknown as { __EARTH__?: E }).__EARTH__?.story?.(), null, { timeout: 60_000 });
async function open(page: Page, q = '') {
  await page.goto(`/?test=1&q=performance${q}`, { waitUntil: 'domcontentloaded' });
  await earth(page);
}
const chapter = (p: Page) => p.evaluate(() => (window as unknown as { __EARTH__: E }).__EARTH__.story()!.chapter);
async function goChapter(page: Page, id: string) {
  // a chapter whose data did not load is deliberately not in the story; only the build with failed series may skip it
  if (process.env.EARTH_DATA_MODE === 'noseries' && ['frozen-frontier', 'vanishing-green', 'under-the-ocean'].includes(id)) return;
  await page.evaluate((c) => document.querySelector(`#story section[data-chapter="${c}"]`)!.scrollIntoView(), id);
  await expect.poll(() => chapter(page), { timeout: 30_000 }).toBe(id);
  await page.evaluate(() => window.scrollBy(0, 1)); await page.waitForTimeout(150);
}
async function explore(page: Page) {
  if ((await page.evaluate(() => document.documentElement.dataset.mode)) === 'story') await page.getByTestId('mode-toggle').click();
  const t = page.getByTestId('panels-toggle');
  if (await t.isVisible()) await t.click();
  await page.evaluate(() => document.querySelectorAll<HTMLElement>('#panels .fold[aria-expanded="false"]').forEach((b) => b.click()));
}

/** Every control a finger or a pointer must hit, measured as it is on screen right now. */
const undersized = (page: Page, min: number) => page.evaluate((m) => [...document.querySelectorAll<HTMLElement>('button, a[href], [role="button"], input, select, summary')]
  .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; })
  .filter((el) => { const r = el.getBoundingClientRect(); return r.width < m || r.height < m; })
  .map((el) => `${el.tagName.toLowerCase()}[${el.getAttribute('data-testid') ?? el.id ?? el.textContent?.trim().slice(0, 18)}] ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`), min);

test('P-01 no sideways scroll, and every control is big enough, in every state of the page @M6', async ({ page }, info) => {
  const min = info.project.name === 'mobile' ? 44 : 24;
  const gate = attachGates(page);
  await open(page);
  const check = async (label: string) => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${label}: no horizontal overflow`).toBe(true);
    expect(await undersized(page, min), `${label}: controls below ${min}px`).toEqual([]);
  };
  await check('story, opening');
  await goChapter(page, 'warming-world'); await check('story, warming world');
  await goChapter(page, 'the-air'); await check('story, the air');
  await goChapter(page, 'vanishing-green'); await check('story, vanishing green');
  await goChapter(page, 'under-the-ocean'); await check('story, under the ocean');
  await goChapter(page, 'frozen-frontier'); await check('story, frozen frontier');
  await goChapter(page, 'future'); await check('story, futures');
  await goChapter(page, 'choice'); await check('story, ending');
  await page.getByTestId('share').click(); await check('share popover open'); await page.keyboard.press('Escape');
  await page.locator('#sources summary').click(); await check('sources table open'); await page.locator('#sources summary').click();
  await explore(page); await check('free exploration, panels open');
  await shot(page, info, 'P-01-explore');
  expect(gate.errors()).toEqual([]);
});

test('P-02 keyboard: a skip link first, a visible focus ring on every stop, Escape closes the share box, the rail works @M6', async ({ page }, info) => {
  const gate = attachGates(page);
  await open(page);
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('skip-link')).toBeFocused();
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => document.activeElement?.id), 'the skip link moves focus to the main content').toBe('main');
  await open(page);   // a fresh load: after a skip link the browser continues from the target, as it should
  await page.keyboard.press('Tab'); await expect(page.getByTestId('skip-link')).toBeFocused();
  const stops: string[] = [];
  for (let i = 0; i < 20; i++) {   // until focus leaves the page
    await page.keyboard.press('Tab');
    const s = await page.evaluate(() => { const el = document.activeElement as HTMLElement | null; if (!el || el === document.body) return null; const cs = getComputedStyle(el); return { name: el.getAttribute('data-testid') ?? el.id ?? el.tagName, ring: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0 || cs.boxShadow !== 'none' }; });
    if (!s) break;
    expect(s.ring, `focus indicator on ${s.name}`).toBe(true);
    stops.push(s.name);
  }
  expect(stops.length, 'a handful of tab stops').toBeGreaterThanOrEqual(5);
  expect(stops, 'the main controls are all reachable by keyboard').toEqual(expect.arrayContaining(['explore', 'share', 'mode-toggle']));
  await page.getByTestId('share').focus(); await page.keyboard.press('Enter');
  await expect(page.getByTestId('share-pop')).toBeVisible();
  await expect(page.getByTestId('share-url'), 'focus moves into the link box').toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('share-pop')).toBeHidden();
  await expect(page.getByTestId('share')).toBeFocused();
  if ((page.viewportSize()?.width ?? 0) > 1100) {
    await page.locator('[data-nav="the-air"]').focus(); await page.keyboard.press('Enter');
    await expect.poll(() => chapter(page), { timeout: 30_000 }).toBe('the-air');
  }
  await shot(page, info, 'P-02-focus');
  expect(gate.errors()).toEqual([]);
});

test('P-03 reduced motion: transitions measured under 250 ms, smooth scrolling off, the ending still appears @M6', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const gate = attachGates(page);
  await open(page);
  const m = await page.evaluate(() => (window as unknown as { __EARTH__: E }).__EARTH__.motion());
  expect(m.reduced).toBe(true);
  expect(m.maxTransitionMs, 'measured on every element').toBeLessThanOrEqual(250);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe('auto');
  await goChapter(page, 'choice');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.locator('.ending')).toHaveCSS('opacity', '1', { timeout: 1500 });   // not a 2.6 s fade
  expect(gate.errors()).toEqual([]);
});

test('P-04 semantics: one main, one banner, one footer, named controls, ordered headings, unique ids, honest labels @M6', async ({ page }) => {
  const gate = attachGates(page);
  await open(page);
  const audit = () => page.evaluate(() => {
    const out: string[] = [];
    const count = (sel: string) => document.querySelectorAll(sel).length;
    if (count('main') !== 1) out.push(`main landmarks: ${count('main')}`);
    if (count('header') !== 1 || document.querySelector('header')!.closest('main, aside, section, article')) out.push('banner must be one and top-level');
    if (count('footer') !== 1 || document.querySelector('footer')!.closest('main, aside, section, article')) out.push('contentinfo must be one and top-level');
    for (const n of document.querySelectorAll('nav')) if (!n.getAttribute('aria-label')) out.push(`nav without a label: ${n.id}`);
    for (const a of document.querySelectorAll('aside')) if (!a.getAttribute('aria-labelledby') && !a.getAttribute('aria-label')) out.push(`aside without a name: ${a.id}`);
    const ids = [...document.querySelectorAll('[id]')].map((e) => e.id), dup = ids.filter((x, i) => ids.indexOf(x) !== i);
    if (dup.length) out.push(`duplicate ids: ${dup.join(',')}`);
    const name = (el: Element) => (el.getAttribute('aria-label') || (el.getAttribute('aria-labelledby') ? document.getElementById(el.getAttribute('aria-labelledby')!)?.textContent : '') || ((el as HTMLInputElement).labels ? [...(el as HTMLInputElement).labels!].map((l) => l.textContent).join(' ') : '') || el.textContent || el.getAttribute('title') || '').trim();
    for (const el of document.querySelectorAll('button, a[href], input, select, summary, [role=slider]')) if (!name(el)) out.push(`no accessible name: ${el.tagName.toLowerCase()}#${el.id}`);
    for (const el of document.querySelectorAll('svg[role=img], canvas[role=img]')) if (!el.getAttribute('aria-label')) out.push(`image without a label: ${el.id}`);
    const lv = [...document.querySelectorAll('h1,h2,h3,h4')].map((h) => Number(h.tagName[1]));
    lv.forEach((l, i) => { if (i === 0 ? l !== 1 : l > lv[i - 1] + 1) out.push(`heading jumps to h${l}`); });
    const first = document.querySelector('a[href], button, input, summary, [tabindex]:not([tabindex="-1"])');
    if (!first?.classList.contains('skip')) out.push('the skip link is not the first stop');
    if (document.querySelector('#timeline-year')?.getAttribute('aria-live') !== 'off') out.push('the year readout would be announced on every scroll tick');
    return out;
  });
  expect(await audit(), 'story mode').toEqual([]);
  const story = await page.getByTestId('story').evaluate(() => document.getElementById('c')!.getAttribute('aria-label'));
  expect(story).toMatch(/Scroll the page/);
  await explore(page);
  expect(await page.evaluate(() => document.getElementById('c')!.getAttribute('aria-label'))).toMatch(/Drag to rotate/);
  expect(await audit(), 'free exploration').toEqual([]);
  expect(gate.errors()).toEqual([]);
});

test('P-05 text contrast: every visible text is at least 4.5:1 (3:1 when large), in every state @M6', async ({ page }) => {
  const gate = attachGates(page);
  await open(page);
  const lum = (c: [number, number, number]) => { const f = c.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const failing = async () => { await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running')); return failingNow(); };
  const failingNow = () => page.evaluate(() => {
    const parse = (s: string): [number, number, number, number] => { const m = s.match(/[\d.]+/g)!.map(Number); return [m[0], m[1], m[2], m[3] ?? 1]; };
    const L = (c: number[]) => { const f = c.slice(0, 3).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
    const bad: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
      if (!own) continue;
      const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden') continue;
      let op = 1, n: HTMLElement | null = el; while (n) { op *= Number(getComputedStyle(n).opacity); n = n.parentElement; }
      if (op < 0.05) continue;
      // background: black, except inside the translucent panels, where the worst case is that same panel over a white globe
      const panel = el.closest('aside, #share-pop, #actions button, #share-copy, details, #panels-toggle, .skip');
      let bg: number[] = [0, 0, 0];
      if (panel) { const p = parse(getComputedStyle(panel).backgroundColor); bg = [0, 1, 2].map((i) => p[i] * p[3] + 255 * (1 - p[3])); if (getComputedStyle(panel).backgroundColor === 'rgba(0, 0, 0, 0)') bg = [0, 0, 0]; }
      const f = parse(cs.color), fg = [0, 1, 2].map((i) => f[i] * f[3] * op + bg[i] * (1 - f[3] * op));
      const lf = L(fg), lb = L(bg), ratio = (Math.max(lf, lb) + 0.05) / (Math.min(lf, lb) + 0.05);
      const size = parseFloat(cs.fontSize), large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
      if (ratio < (large ? 3 : 4.5)) bad.push(`${ratio.toFixed(2)} ${el.tagName.toLowerCase()}#${el.id || el.className || ''} "${el.textContent!.trim().slice(0, 28)}" ${cs.color}`);
    }
    return bad;
  });
  void lum;
  expect(await failing(), 'opening').toEqual([]);
  for (const c of ['warming-world', 'the-air', 'vanishing-green', 'under-the-ocean', 'frozen-frontier', 'future', 'choice']) { await goChapter(page, c); expect(await failing(), c).toEqual([]); }
  await page.getByTestId('share').click(); expect(await failing(), 'share box').toEqual([]); await page.keyboard.press('Escape');
  await explore(page); expect(await failing(), 'free exploration').toEqual([]);
  await page.locator('#sources summary').click(); expect(await failing(), 'sources table').toEqual([]);
  expect(gate.errors()).toEqual([]);
});

test('P-06 the self-check walks the story on this device, verifies every chapter and reports it, then puts things back @M6', async ({ page }, info) => {
  const gate = attachGates(page);
  await open(page);
  const y0 = await page.evaluate(() => window.scrollY);
  await page.locator('#sources summary').click();
  await page.getByTestId('diag-run').click();
  await expect(page.getByTestId('diag-banner')).toBeVisible();
  await expect(page.getByTestId('diag-out')).toBeVisible({ timeout: 120_000 });
  const report = await page.getByTestId('diag-out').inputValue();
  expect(report).toMatch(/^EARTH self-check · \d+ of \d+ checks passed/);
  for (const id of ['living-planet', 'warming-world', 'the-air', 'vanishing-green', 'under-the-ocean', 'frozen-frontier', 'future', 'choice']) expect(report, id).toMatch(new RegExp(`✔ ${id}`));
  expect(report, 'no failed check').not.toContain('✘');
  const w = /warming-world.*year (\d{4}) → (\d{4})/.exec(report);                 // the warming chapter really played the record (sampled at 25% and 92% of the chapter)
  expect(w, 'the warming chapter reports its years').not.toBeNull();
  const last = ((await (await page.request.get('/data/gistemp-annual.json')).json()) as { years: number[] }).years.at(-1)!;
  expect(Number(w![1])).toBeLessThan(1935); expect(Number(w![2])).toBe(last);
  expect(report).toMatch(/timeline: projection/);                      // and the futures chapter really switched the timeline
  expect(report).toMatch(/ending text visible: yes/);
  expect(report).toMatch(/frame rate while scrolling the story: median [\d.]+ ms/);
  expect(report).toContain('errors since load: none');
  expect(report).toContain('Nothing in this report leaves your browser');
  expect(await page.evaluate(() => window.scrollY), 'put back where it was').toBe(y0);
  await expect(page.getByTestId('diag-banner')).toBeHidden();
  await page.getByTestId('diag-copy').click();
  await expect(page.getByTestId('diag-msg')).toHaveText(/copied|Select the text/);
  await shot(page, info, 'P-06-selfcheck');
  expect(gate.errors()).toEqual([]);
});

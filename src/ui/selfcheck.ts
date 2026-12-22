import type { ManifestLike } from '../data/manifest';

export interface CheckEnv {
  story(): { chapter: string; progress: number; engine: string; triggers: number; scrubbed: number } | undefined;
  rig(): { lon: number; lat: number; alt: number } | null | undefined;
  stage(): { frames: number; shaderErrors: number; drawCalls: number } | null;
  gpu(): string | null;
  tier: string; build: string; errors(): string[];
  manifest: ManifestLike & { textures?: { id: string }[] };
  setMode(m: 'story' | 'explore'): void;
}

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const frame = () => new Promise<number>((r) => requestAnimationFrame(r));
const dlon = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
const lonS = (v: number) => `${Math.abs(v).toFixed(1)}°${v < 0 ? 'W' : 'E'}`, latS = (v: number) => `${Math.abs(v).toFixed(1)}°${v < 0 ? 'S' : 'N'}`;
const pct = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
const yearNow = () => Number($('#timeline-year').textContent);

/**
 * Walks the story on this device: for each chapter, checks the camera against what the page declares, the year, the layer hand-off
 * and the sentence; then scrolls the whole story once while timing frames. Returns a plain-text report. Sends nothing anywhere.
 */
export async function runSelfCheck(env: CheckEnv, o: { holdMs?: number; walkMs?: number } = {}): Promise<string> {
  const hold = o.holdMs ?? 600, walk = o.walkMs ?? 7000;
  const startMode = document.documentElement.dataset.mode === 'explore' ? 'explore' : 'story', y0 = window.scrollY;
  if (startMode === 'explore') env.setMode('story');
  const sections = [...document.querySelectorAll<HTMLElement>('#story section[data-chapter]')];
  const jump = async (sec: HTMLElement, t: number) => { const top = sec.getBoundingClientRect().top + window.scrollY; window.scrollTo(0, top + Math.max(0, sec.offsetHeight - innerHeight) * t); await sleep(hold); };

  let pass = 0, total = 0;
  const check = (ok: boolean) => { total++; if (ok) pass++; return ok ? '✔' : '✘'; };
  const rows: string[] = [];
  window.scrollTo(0, 0); await sleep(hold);
  for (const sec of sections) {
    const id = sec.dataset.chapter ?? '', want = { lon: Number(sec.dataset.camLon), lat: Number(sec.dataset.camLat), alt: Number(sec.dataset.camAlt) };
    const bits: string[] = [];
    let ok = true;
    if (sec.dataset.years) {
      await jump(sec, 0.25); const a = yearNow();
      await jump(sec, 0.6);
      const mid = env.story(), r = env.rig();
      bits.push(`chapter ${mid?.chapter === id ? 'current' : `NOT current (${mid?.chapter ?? 'none'})`}`);
      ok = ok && mid?.chapter === id;
      const camOk = !!r && dlon(r.lon, want.lon) < 0.6 && Math.abs(r.lat - want.lat) < 0.6 && Math.abs(r.alt / want.alt - 1) < 0.03;
      ok = ok && camOk;
      bits.push(r ? `camera ${lonS(r.lon)} ${latS(r.lat)} ${Math.round(r.alt / 1000)} km (declared ${lonS(want.lon)} ${latS(want.lat)} ${Math.round(want.alt / 1000)} km)` : 'camera: no stage');
      if (sec.dataset.layer === 'temperature') {
        if ($('#temp').dataset.map === 'no') bits.push(`temperature map unavailable (${env.manifest.unavailable?.temperature_map ?? 'see data sets'}); global means only`);
        else { const sent = !!$('#temp').dataset.frameYear; bits.push(`temperature map handed to the globe: ${sent ? 'yes' : 'NO'}`); ok = ok && sent; }
      }
      await jump(sec, 0.92); const b = yearNow();
      const forward = Number.isFinite(a) && Number.isFinite(b) && b - a > 10;
      bits.push(`year ${a} → ${b}${forward ? '' : ' (did not advance)'}`); ok = ok && forward;
      if (sec.dataset.years === 'scenarios') { const k = $('#timeline').dataset.kind; bits.push(`timeline: ${k}`); ok = ok && k === 'projection'; }
      const line = sec.querySelector<HTMLElement>('[data-story-line]')?.textContent?.trim() ?? '';
      bits.push(`says “${line.slice(0, 54)}${line.length > 54 ? '…' : ''}”`); ok = ok && line.length > 0;
    } else {
      await jump(sec, 0.6);
      const s = env.story(), r = env.rig();
      ok = s?.chapter === id;
      bits.push(`chapter ${ok ? 'current' : `NOT current (${s?.chapter ?? 'none'})`}`);
      const camOk = !!r && dlon(r.lon, want.lon) < 0.6 && Math.abs(r.lat - want.lat) < 0.6 && Math.abs(r.alt / want.alt - 1) < 0.03;
      ok = ok && camOk;
      bits.push(r ? `camera ${lonS(r.lon)} ${latS(r.lat)} ${Math.round(r.alt / 1000)} km (declared ${Math.round(want.alt / 1000)} km)` : 'camera: no stage');
      if (sec.hasAttribute('data-ending')) { await jump(sec, 0.95); await sleep(2800); const shown = getComputedStyle($('.ending')).opacity === '1'; bits.push(`ending text visible: ${shown ? 'yes' : 'NO'}`); ok = ok && shown; }
    }
    rows.push(`  ${check(ok)} ${id.padEnd(14)} ${bits.join('; ')}`);
  }

  // one continuous pass over the whole story, timing every frame
  const stage0 = env.stage()?.frames ?? 0;
  window.scrollTo(0, 0); await sleep(300);
  const span = document.documentElement.scrollHeight - innerHeight, deltas: number[] = [];
  let last = await frame(); const t0 = performance.now();
  for (;;) {
    const now = await frame(); deltas.push(now - last); last = now;
    const p = Math.min(1, (performance.now() - t0) / walk);
    window.scrollTo(0, span * p);
    if (p >= 1) break;
  }
  const d = deltas.slice(3).sort((a, b) => a - b), med = pct(d, 0.5), p95 = pct(d, 0.95), worst = d[d.length - 1], slow = d.filter((x) => x > 33.4).length;
  const rendered = (env.stage()?.frames ?? 0) - stage0;

  window.scrollTo(0, y0); await sleep(250);
  if (startMode === 'explore') env.setMode('explore');

  const m = env.manifest, st = env.story(), sg = env.stage(), errs = env.errors();
  const tex = (m.textures ?? []).map((t) => t.id).join(', ') || 'none';
  const un = Object.entries(m.unavailable ?? {}).map(([k, v]) => `${k} (${v})`).join('; ') || 'nothing';
  const ds = (m.datasets ?? []).map((x) => x.id).join(', ') || 'none';
  const gate = check(errs.length === 0 && (sg?.shaderErrors ?? 0) === 0);
  return [
    `EARTH self-check · ${pass} of ${total} checks passed`,
    `build: ${env.build} · run: ${new Date().toISOString()}`,
    `device: ${navigator.userAgent.replace(/\s+/g, ' ').slice(0, 120)}`,
    `screen: ${innerWidth}×${innerHeight} @${devicePixelRatio}x · touch: ${matchMedia('(pointer: coarse)').matches ? 'yes' : 'no'} · reduced motion: ${matchMedia('(prefers-reduced-motion: reduce)').matches ? 'yes' : 'no'}`,
    sg ? `graphics: WebGL2 yes · ${env.gpu() ?? 'renderer hidden by the browser'} · quality tier ${env.tier} · ${sg.drawCalls} draw calls · shader errors ${sg.shaderErrors}` : 'graphics: this page has no WebGL stage',
    `story engine: ${st?.engine ?? 'not running'}${st && st.engine === 'gsap' ? ` · ${st.triggers} scroll triggers, ${st.scrubbed} scrubbed` : ''}`,
    `textures: ${tex}`, `data sets: ${ds}`, `unavailable: ${un}`,
    'story walk (camera, year, layers and text of every chapter):', ...rows,
    `frame rate while scrolling the story: median ${med.toFixed(1)} ms (${(1000 / med).toFixed(0)} fps), 95th percentile ${p95.toFixed(1)} ms, slowest ${worst.toFixed(0)} ms, ${((slow / d.length) * 100).toFixed(1)}% of ${d.length} frames over 33 ms${sg ? `, ${rendered} frames drawn` : ''}`,
    `${gate} errors since load: ${errs.length ? '' : 'none'}`, ...errs.map((e) => `    ${e}`),
    'Nothing in this report leaves your browser: you choose whether to copy it.',
  ].join('\n');
}

/** The "Run self-check" button inside the sources box. */
export function initSelfCheck(env: CheckEnv) {
  const run = $<HTMLButtonElement>('#diag-run'), out = $<HTMLTextAreaElement>('#diag-out'), copy = $<HTMLButtonElement>('#diag-copy'), msg = $('#diag-msg'), banner = $('#diag-banner'), details = $<HTMLDetailsElement>('#sources');
  let busy = false;
  run.addEventListener('click', async () => {
    if (busy) return;
    busy = true; run.disabled = true; details.open = false; banner.hidden = false; msg.textContent = '';
    try { out.value = await runSelfCheck(env); } catch (e) { out.value = `The self-check could not finish: ${e instanceof Error ? e.message : String(e)}`; }
    banner.hidden = true; busy = false; run.disabled = false;
    out.hidden = false; copy.hidden = false; details.open = true; out.focus(); out.setSelectionRange(0, out.value.length); out.scrollTop = 0; // select it all for copying, but show the top: the verdict is the first line
  });
  copy.addEventListener('click', async () => {
    out.select();
    try { await navigator.clipboard.writeText(out.value); msg.textContent = 'Report copied.'; } catch { msg.textContent = 'Select the text and copy it.'; }
  });
}

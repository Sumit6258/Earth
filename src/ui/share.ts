import { fromQuery, type ShareState, type Scenario } from '../app/deeplink';
import { applyShare, captureShare, shareHref, type ShareEnv } from '../app/share';
import type { TimeStore } from '../app/time';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

/** Reads the whole current state from the page, for a link. */
export function readEnv(time: TimeStore, rig: () => ShareEnv['rig']): ShareEnv {
  const html = document.documentElement.dataset.mode === 'explore' ? 'explore' : 'story';
  return {
    mode: html, chapter: document.body.dataset.chapter ?? '', year: time.year, rig: rig(),
    temperatureOn: !!document.querySelector<HTMLInputElement>('#temp-on')?.checked,
    scenario: document.querySelector<HTMLElement>('#future')?.dataset.scenario || null,
  };
}

/** Restores a shared state. Runs before the story starts, so a free-exploration link opens in free exploration. */
export function restoreShared(state: ShareState, time: TimeStore, range: [number, number] | null): boolean {
  const explore = applyShare(state, {
    time, range,
    setTemperature: (on) => { const b = document.querySelector<HTMLInputElement>('#temp-on'); if (b && b.checked !== on) { b.checked = on; b.dispatchEvent(new Event('change')); } },
    setScenario: (id: Scenario) => { const r = document.querySelector<HTMLInputElement>(`#future-pick input[value="${id}"]`); if (r && !r.checked) { r.checked = true; r.dispatchEvent(new Event('change')); } },
  });
  if (explore) document.documentElement.dataset.mode = 'explore';
  return explore;
}

export const stateFromLocation = () => fromQuery(location.search).state;

/** The Share button: builds the link from the live state, shows it, and copies it where the browser allows. */
export function initShare(env: () => ShareEnv) {
  const btn = $<HTMLButtonElement>('#share'), pop = $('#share-pop'), input = $<HTMLInputElement>('#share-url'), msg = $('#share-msg'), copy = $<HTMLButtonElement>('#share-copy');
  const url = () => shareHref(location.origin, location.pathname, captureShare(env()));
  const close = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  const doCopy = async () => {
    input.select();
    try { await navigator.clipboard.writeText(input.value); msg.textContent = 'Link copied.'; } catch { msg.textContent = 'Select the link and copy it.'; }
  };
  btn.addEventListener('click', async () => {
    if (!pop.hidden) { close(); return; }
    input.value = url(); pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); msg.textContent = ''; input.focus();
    if (typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title: document.title, url: input.value }); close(); return; } catch { /* dismissed: keep the link visible */ }
    }
    await doCopy();
  });
  copy.addEventListener('click', doCopy);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.hidden) { close(); btn.focus(); } });
  document.addEventListener('pointerdown', (e) => { if (!pop.hidden && !(e.target as Element).closest('#share-pop, #share')) close(); });
  return { url };
}

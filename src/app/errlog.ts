const MAX = 20;
const seen = new Set<string>();
const log: string[] = [];
const push = (m: string) => { const s = m.replace(/\s+/g, ' ').slice(0, 240); if (seen.has(s) || log.length >= MAX) return; seen.add(s); log.push(s); };
const show = (x: unknown) => { if (x instanceof Error) return x.message; if (typeof x === 'string') return x; try { return JSON.stringify(x); } catch { return String(x); } };

/** Remembers what went wrong since the page loaded, so the self-check can report it. Everything stays in this tab. */
export function installErrorLog() {
  addEventListener('error', (e) => {
    const t = e.target as unknown as Element | Window | null;
    if (t && t !== window && 'tagName' in t) push(`failed to load: ${(t as HTMLImageElement).src || (t as HTMLLinkElement).href || t.tagName}`);
    else push(`error: ${e.message}${e.filename ? ` (${e.filename.split('/').pop()}:${e.lineno})` : ''}`);
  }, true);
  addEventListener('unhandledrejection', (e) => push(`unhandled rejection: ${show(e.reason)}`));
  const orig = console.error.bind(console);
  console.error = (...a: unknown[]) => { push(`console.error: ${a.map(show).join(' ')}`); orig(...a); };
}

export const recordedErrors = () => [...log];

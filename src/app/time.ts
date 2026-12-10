/** The one shared "year" of the time machine. Every layer subscribes; the timeline is the only thing that sets it. */
export class TimeStore {
  private y: number;
  private subs = new Set<(year: number) => void>();
  constructor(initial: number) { this.y = Math.round(initial); }
  get year() { return this.y; }
  set(year: number) {
    const v = Math.round(year);
    if (!Number.isFinite(v) || v === this.y) return;
    this.y = v;
    this.subs.forEach((f) => f(v));
  }
  /** Calls back immediately with the current year, then on every change. Returns an unsubscribe function. */
  subscribe(f: (year: number) => void) { this.subs.add(f); f(this.y); return () => { this.subs.delete(f); }; }
}

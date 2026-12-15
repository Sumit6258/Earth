import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

/**
 * GSAP + ScrollTrigger drive the story. One scrubbed trigger over the whole story feeds scroll position to the controller
 * (camera, year, layers); one scrubbed timeline per chapter rises its text in and out. Native scrolling is never hijacked.
 */
export function attachGsap(update: (scrollY: number) => void, sections: HTMLElement[], reduced: boolean) {
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });
  ScrollTrigger.create({ trigger: '#story', start: 'top top', end: 'bottom bottom', scrub: true, onUpdate: (self) => update(self.scroll()) });
  if (!reduced) {
    for (const sec of sections) {
      const text = sec.querySelector<HTMLElement>('.stick > div');
      if (!text || sec.hasAttribute('data-ending')) continue; // the ending is revealed by the controller and stays
      gsap.timeline({ scrollTrigger: { trigger: sec, start: 'top 75%', end: 'bottom 25%', scrub: 0.5 } })
        .fromTo(text, { opacity: 0, y: 28 }, { opacity: 1, y: 0, duration: 0.12, ease: 'none' })
        .to(text, { opacity: 1, duration: 0.76 })
        .to(text, { opacity: 0, y: -28, duration: 0.12, ease: 'none' });
    }
  }
  window.addEventListener('load', () => ScrollTrigger.refresh());
  return {
    count: () => ScrollTrigger.getAll().length,
    scrubbed: () => ScrollTrigger.getAll().filter((s) => !!s.vars.scrub).length,
  };
}

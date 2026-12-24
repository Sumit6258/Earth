/** Makes a panel's heading a button that folds the panel, so several panels fit one screen. Folding applies in free exploration only (CSS): the story always shows the panel it is about. */
export function foldable(aside: HTMLElement, open: boolean) {
  const h = aside.querySelector('h2');
  if (!h || h.querySelector('button')) return;
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'fold'; btn.textContent = h.textContent;
  h.replaceChildren(btn);
  const set = (o: boolean) => { aside.classList.toggle('folded', !o); btn.setAttribute('aria-expanded', String(o)); };
  btn.addEventListener('click', () => set(aside.classList.contains('folded')));
  set(open);
}

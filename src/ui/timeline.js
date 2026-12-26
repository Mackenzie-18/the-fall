// Thin vertical timeline on the right: year + era, click to jump.
export function buildTimeline(chapters, sections, jump) {
  const nav = document.createElement('nav');
  nav.className = 'timeline';
  nav.setAttribute('aria-label', 'Eras');
  const ol = document.createElement('ol');
  const items = chapters.map((c, k) => {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = `#${c.id}`;
    a.className = 'timeline__item';
    a.innerHTML = `<span class="timeline__dot" aria-hidden="true"></span><span class="timeline__year">${c.timeline}</span><span class="timeline__era">${c.kind === 'intro' ? 'The journey of the apple' : c.title}</span>`;
    a.addEventListener('click', (e) => { e.preventDefault(); jump(k); });
    li.append(a);
    ol.append(li);
    return a;
  });
  const fill = document.createElement('span');
  fill.className = 'timeline__fill';
  fill.setAttribute('aria-hidden', 'true');
  nav.append(fill, ol);
  document.body.append(nav);
  let last = -1;
  return {
    update(k, progress) {
      if (k !== last) {
        items.forEach((a, i) => { a.classList.toggle('is-active', i === k); a.classList.toggle('is-past', i < k); if (i === k) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current'); });
        last = k;
      }
      fill.style.transform = `scaleY(${progress.toFixed(4)})`;
    },
  };
}

// Shared motion behaviours, loaded once site-wide (Base.astro): scroll-reveal, stat count-up, and the
// testimonial carousel's auto-advance. CSS transitions/animations handle their own prefers-reduced-motion via
// the global near-zero-duration override in base.css; the *JS-driven* motion here (the counter's manual rAF
// loop, and the carousel's) checks the media query directly since that global CSS override can't reach into
// JS math or a rAF loop.
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// --- Scroll-reveal: fade + rise the first time an element enters the viewport, then stop watching it. ---
if ('IntersectionObserver' in window) {
  const revealIo = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('is-visible');
        revealIo.unobserve(e.target);
      }
    },
    { threshold: 0.15, rootMargin: '0px 0px -8% 0px' },
  );
  document.querySelectorAll('.reveal').forEach((el) => revealIo.observe(el));

  // --- Stat count-up: "2,400+" style numbers animate from 0 up to their own value once visible. ---
  const countTargets = document.querySelectorAll<HTMLElement>('.phil-stats-row b, .metrics .metric b');
  if (countTargets.length && !reduceMotion()) {
    const countIo = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          countIo.unobserve(e.target);
          animateCount(e.target as HTMLElement);
        }
      },
      { threshold: 0.4 },
    );
    countTargets.forEach((el) => countIo.observe(el));
  }
}

function animateCount(el: HTMLElement) {
  const final = el.textContent ?? '';
  const target = parseInt(final.replace(/[^\d]/g, ''), 10);
  if (!Number.isFinite(target) || target <= 0) return;
  const duration = 1000;
  const start = performance.now();
  const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
  function frame(now: number) {
    const p = Math.min(1, (now - start) / duration);
    const value = Math.round(target * easeOutExpo(p));
    el.textContent = value.toLocaleString('en-US');
    if (p < 1) requestAnimationFrame(frame);
    else el.textContent = final; // restores the exact original string (comma + "+") on completion
  }
  requestAnimationFrame(frame);
}

// --- Testimonial carousel: auto-revolving, pauses while held. One mechanism, same on every platform, driven
// entirely by a CSS transform — deliberately NOT a scroll container (see .tcarousel in layout.css). This
// component has a long history of real-device-only bugs (stuck dead space, invisible content, non-smooth
// dragging), and every one of them traced back to some form of native scrolling on iOS — rubber-band overscroll
// fighting a JS-driven position, a CSS mask combined with touch-momentum compositing, a scroll container
// mismeasuring its own bounds. A transform never scrolls at all, so none of that can happen; this is also the
// one version of this carousel that was never reported broken, across every other attempt. Deliberately simple
// on purpose this time: just auto-advance + pause/resume, no drag-to-navigate (which is what introduced the
// wrap-math and axis-detection bugs in earlier attempts) — arrow keys cover manual navigation instead, which
// also means prefers-reduced-motion (autoplay off) still leaves a way to see every card. ---
document.querySelectorAll<HTMLElement>('[data-marquee]').forEach((el) => {
  const track = el.querySelector<HTMLElement>('.tcarousel-track');
  if (!track) return;

  const SPEED = 36; // px/s
  let paused = false; // hover (gated to hover-capable devices below) / focus / finger-down
  let last = performance.now();
  let pos = 0;

  // Content is rendered 2x in the markup (index.astro) so the loop wraps with no visible seam.
  const loopWidth = () => track.scrollWidth / 2;
  const wrap = (p: number, lw: number) => { const r = p % lw; return r < 0 ? r + lw : r; };
  const render = () => { track.style.transform = `translateX(${-pos}px)`; };

  function tick(now: number) {
    // Clamped so a long background/throttled gap (tab switched away, phone locked) resumes smoothly from
    // wherever it visually was instead of jumping far ahead to "catch up" for time nobody was watching.
    const dt = Math.min(now - last, 100);
    last = now;
    if (!paused && !reduceMotion()) {
      const lw = loopWidth();
      // track.scrollWidth can still read as 0 on the very first frame or two, before layout has fully settled —
      // lw would be 0, and pos % 0 is NaN, which never recovers on its own once it poisons pos, since NaN
      // propagates through every later frame's arithmetic forever. Skip the write until lw is usable.
      if (lw > 0) { pos = wrap(pos + (SPEED * dt) / 1000, lw); render(); }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  el.addEventListener('touchstart', () => { paused = true; }, { passive: true });
  el.addEventListener('touchend', () => { paused = false; }, { passive: true });
  el.addEventListener('touchcancel', () => { paused = false; }, { passive: true });
  el.addEventListener('mousedown', () => { paused = true; });
  window.addEventListener('mouseup', () => { paused = false; });

  if (matchMedia('(hover: hover)').matches) {
    el.addEventListener('mouseenter', () => { paused = true; });
    el.addEventListener('mouseleave', () => { paused = false; });
  }
  el.addEventListener('focusin', () => { paused = true; });
  el.addEventListener('focusout', () => { paused = false; });

  // Arrow-key navigation: the one way to move between cards on purpose (there's no drag this time), and the
  // only way at all for a visitor with prefers-reduced-motion set, since autoplay is off for them above.
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const lw = loopWidth();
    if (lw <= 0) return;
    pos = wrap(pos + (e.key === 'ArrowRight' ? 80 : -80), lw);
    render();
    e.preventDefault();
  });
});

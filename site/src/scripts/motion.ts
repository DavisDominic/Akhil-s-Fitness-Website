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

// --- Testimonial carousel: one card visible at a time, auto-rotating, pauses while held, plus explicit prev/
// next buttons. Every card already sits in the SAME grid cell (see .tcarousel-track in layout.css) — this just
// toggles which one has the .is-current class. There is no sliding track, no transform, no scroll container, no
// duplicated content anywhere: nothing in this design can be measured wider than its own box, which is what
// every earlier version of this carousel eventually tripped over on some real device or other. ---
document.querySelectorAll<HTMLElement>('[data-marquee]').forEach((el) => {
  const track = el.querySelector<HTMLElement>('.tcarousel-track');
  const cards = track ? [...track.querySelectorAll<HTMLElement>('.tcard')] : [];
  if (!track || cards.length === 0) return;

  const INTERVAL_MS = 3000;
  let current = cards.findIndex((c) => c.classList.contains('is-current'));
  if (current < 0) current = 0;
  let paused = false;
  let timer: ReturnType<typeof setInterval> | undefined;

  // Combined with a scale and a slight rotation, not just a slide: the incoming card grows in from slightly
  // smaller than full size with a bit of tilt (feels like a physical card being tossed into place, not just
  // sliding past flat) and un-rotates as it settles, while the outgoing one shrinks and tilts the other way as
  // it goes — all transform functions, so they animate together as one smooth interpolation, no separate
  // transition needed. dir: +1 slides the incoming card in from the right (next), -1 from the left (prev), 0 is
  // the initial no-animation state (unused here — the server already marks index 0 current — kept for reuse).
  const REST = 'translateX(0) scale(1) rotate(0deg)';
  const offscreen = (dir: number) => `translateX(${dir * 100}%) scale(.82) rotate(${dir * 8}deg)`;
  function render(dir: 1 | -1 | 0) {
    cards.forEach((c, i) => {
      const willBeCurrent = i === current;
      const wasCurrent = c.classList.contains('is-current');
      if (willBeCurrent && !wasCurrent && dir !== 0) {
        // Snap the incoming card off-screen (and slightly shrunk) with no transition, THEN re-enable transitions
        // and let it animate in from there — the standard "set start state, force layout, animate" sequence;
        // without the forced reflow (reading offsetWidth) the browser can coalesce both style writes into one
        // frame and skip the animation entirely.
        c.style.transition = 'none';
        c.style.transform = offscreen(dir);
        void c.offsetWidth;
        c.style.transition = '';
      }
      c.classList.toggle('is-current', willBeCurrent);
      c.setAttribute('aria-hidden', String(!willBeCurrent));
      if (willBeCurrent) c.style.transform = REST;
      else if (wasCurrent && dir !== 0) c.style.transform = offscreen(-dir); // slide out + shrink the other way
      else c.style.transform = '';
    });
  }

  function goTo(index: number, dir: 1 | -1) {
    current = ((index % cards.length) + cards.length) % cards.length;
    render(dir);
  }

  function startTimer() {
    clearInterval(timer);
    if (reduceMotion() || cards.length <= 1) return; // reduced-motion visitors still have buttons + arrow keys
    timer = setInterval(() => { if (!paused) goTo(current + 1, 1); }, INTERVAL_MS);
  }
  startTimer();

  el.querySelector('[data-next]')?.addEventListener('click', () => goTo(current + 1, 1));
  el.querySelector('[data-prev]')?.addEventListener('click', () => goTo(current - 1, -1));

  el.addEventListener('touchstart', () => { paused = true; }, { passive: true });
  el.addEventListener('touchend', () => { paused = false; }, { passive: true });
  el.addEventListener('touchcancel', () => { paused = false; }, { passive: true });
  el.addEventListener('mousedown', () => { paused = true; });
  window.addEventListener('mouseup', () => { paused = false; });

  // Gated to devices that actually support hover — a touch tap leaves a "sticky" :hover with nothing to clear it.
  if (matchMedia('(hover: hover)').matches) {
    el.addEventListener('mouseenter', () => { paused = true; });
    el.addEventListener('mouseleave', () => { paused = false; });
  }
  el.addEventListener('focusin', () => { paused = true; });
  el.addEventListener('focusout', () => { paused = false; });

  el.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { goTo(current - 1, -1); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { goTo(current + 1, 1); e.preventDefault(); }
  });
});

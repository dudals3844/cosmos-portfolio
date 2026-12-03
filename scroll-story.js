'use strict';
// One engine drives every scroll scene. Each [data-scroll-story] track receives its progress as --story-progress,
// its step as data-step and --story-step, and a `storyprogress` event. Steps are equal shares of the track
// (data-steps) or begin at listed progress values (data-beats). While a scene is on screen its progress glides
// to the scroll position instead of jumping, so a wheel notch does not snap the drawing.
(() => {
  const math = window.ScrollProgress;
  if (!math) { console.warn('Scroll scenes stay on their first step: scroll-progress.js did not load.'); return; }
  // Time constant of the glide. Short enough to stay attached to the finger, long enough to hide wheel steps.
  const GLIDE_MS = 110;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const twoDigits = number => String(number).padStart(2, '0');
  const tracks = [...document.querySelectorAll('[data-scroll-story]')].map(el => {
    const starts = el.dataset.beats ? el.dataset.beats.split(',').map(Number) : null;
    const count = starts ? starts.length + 1 : Number(el.dataset.steps) || 1;
    // The pin is the track's first child; an optional [data-story-meter] inside it shows "02 / 04".
    return { el, starts, count, pin: el.firstElementChild, meter: el.querySelector('[data-story-meter]'), shown: null, step: null, pinHeight: null };
  }).filter(track => track.pin);
  let frame = 0, last = 0;
  const still = () => reduced.matches || document.body.classList.contains('motion-paused');

  function render(now) {
    frame = 0;
    const elapsed = last ? Math.min(now - last, 100) : 16;
    const jump = still();
    let gliding = false;
    // Every track is measured before any is updated: the scenes write styles as they hear their progress,
    // and a write between two measurements would make the browser lay the page out again for each track.
    const measured = tracks.map(track => ({ rect: track.el.getBoundingClientRect(), pinHeight: track.pin.offsetHeight }));
    tracks.forEach((track, index) => {
      const { rect, pinHeight } = measured[index];
      const target = math.trackProgress(rect.top, rect.height, innerHeight);
      // Only a scene being watched needs to glide; the rest jump so they are already right when they arrive.
      const onScreen = rect.bottom > 0 && rect.top < innerHeight;
      // CSS centres a pin in the viewport with its own height.
      if (pinHeight !== track.pinHeight) {
        track.pinHeight = pinHeight;
        track.el.style.setProperty('--pin-height', `${pinHeight}px`);
      }
      const next = jump || !onScreen || track.shown === null ? target : math.damp(track.shown, target, elapsed, GLIDE_MS);
      if (next !== target) gliding = true;
      if (next === track.shown) return;
      track.shown = next;
      const step = track.starts ? math.beatAt(next, track.starts) : math.stepAt(next, track.count);
      track.el.style.setProperty('--story-progress', next.toFixed(4));
      if (step !== track.step) {
        track.step = step;
        track.el.dataset.step = step;
        track.el.style.setProperty('--story-step', step);
        if (track.meter) track.meter.textContent = `${twoDigits(step + 1)} / ${twoDigits(track.count)}`;
      }
      track.el.dispatchEvent(new CustomEvent('storyprogress', { detail: { progress: next, step } }));
    });
    last = gliding ? now : 0;
    if (gliding) frame = requestAnimationFrame(render);
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(render);
  }

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  window.addEventListener('pageshow', schedule);
  reduced.addEventListener('change', schedule);
  const sizes = new ResizeObserver(schedule);
  tracks.forEach(track => sizes.observe(track.el));
  // Turning motion off changes which scenes are pinned without always resizing them.
  new MutationObserver(schedule).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  document.fonts.ready.then(schedule);
  render(performance.now());
})();

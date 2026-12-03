'use strict';
(() => {
  const tracks = [...document.querySelectorAll('[data-scroll-story]')];
  const lastProgress = new WeakMap();
  let frame = 0;

  function render() {
    frame = 0;
    for (const track of tracks) {
      const rect = track.getBoundingClientRect();
      const distance = Math.max(1, rect.height - window.innerHeight);
      const progress = Math.max(0, Math.min(1, -rect.top / distance));
      if (lastProgress.get(track) === progress) continue;
      lastProgress.set(track, progress);
      const count = Number(track.dataset.steps);
      const step = Math.min(count - 1, Math.floor(progress * count));
      track.style.setProperty('--story-progress', progress);
      track.dataset.step = step;
      track.dispatchEvent(new CustomEvent('storyprogress', {detail: {progress, step}}));
    }
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(render);
  }

  window.addEventListener('scroll', schedule, {passive: true});
  window.addEventListener('resize', schedule);
  window.addEventListener('pageshow', schedule);
  const sizes = new ResizeObserver(schedule);
  tracks.forEach(track => sizes.observe(track));
  document.fonts.ready.then(schedule);
  render();
})();

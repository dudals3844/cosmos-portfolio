'use strict';
(() => {
  const scene = document.querySelector('.sandbox-scroll');
  if (!scene) return;

  // Progress ranges align with each of the five captions.
  const phases = {
    cut: [.04, .17],
    cage: [.15, .21],
    mount: [.21, .37],
    lock: [.40, .50],
    prompt: [.55, .60],
    request: [.60, .69],
    analysis: [.69, .79],
    verify: [.80, .85],
    eval: [.85, .98],
  };

  scene.addEventListener('storyprogress', ({ detail: { progress } }) => {
    for (const [name, [start, end]] of Object.entries(phases)) {
      const phase = Math.max(0, Math.min(1, (progress - start) / (end - start)));
      scene.style.setProperty(`--${name}`, phase);
    }
  });
})();

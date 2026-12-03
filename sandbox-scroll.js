'use strict';
(() => {
  // The operations scene borrows this scene's classes for its frame, and times its own motion in CSS.
  const scene = document.querySelector('.sandbox-scroll:not(.ops-watch)');
  if (!scene) return;

  // name: [caption, from, to] — the share of that caption's scroll the phase plays over,
  // so a phase cannot drift under another caption when the number of steps changes.
  const phases = {
    cut: [0, .15, .8],
    cage: [0, .8, 1],
    mount: [1, .05, .85],
    lock: [2, 0, .2],
    net: [2, .14, .94],
    prompt: [3, 0, .2],
    request: [3, .2, .6],
    analysis: [3, .6, .98],
    omge: [4, 0, .16],
    graph: [4, .12, .94],
    leave: [5, 0, .14],
    verify: [5, .1, .3],
    eval: [5, .3, .95],
  };
  const captions = Number(scene.dataset.steps);

  scene.addEventListener('storyprogress', ({ detail: { progress } }) => {
    const at = progress * captions;
    for (const [name, [caption, from, to]] of Object.entries(phases)) {
      const phase = Math.max(0, Math.min(1, (at - caption - from) / (to - from)));
      scene.style.setProperty(`--${name}`, phase.toFixed(4));
    }
  });
})();

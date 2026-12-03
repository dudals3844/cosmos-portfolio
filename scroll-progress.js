'use strict';
// Scroll math shared by the scroll scenes and the chapter timeline. No DOM access, so it runs under node --test.
(root => {
  const clamp01 = value => Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

  // How far a pinned track has scrolled: 0 when its top meets the viewport top, 1 when its bottom meets the viewport bottom.
  const trackProgress = (top, height, viewport) => clamp01(-top / Math.max(1, height - viewport));

  // Which of `count` equal steps a progress falls in.
  const stepAt = (progress, count) => Math.min(count - 1, Math.floor(clamp01(progress) * count));

  // Which beat a progress falls in, when the later beats begin at the `starts` progress values.
  const beatAt = (progress, starts) => starts.reduce((beat, start, index) => progress >= start ? index + 1 : beat, 0);

  // Frame-rate independent easing: closes about 63% of the gap every `tau` ms, and lands exactly on the
  // target once the gap is under `epsilon` so the caller's animation loop can stop.
  function damp(current, target, elapsed, tau, epsilon = .0005) {
    if (!(elapsed > 0) || !(tau > 0)) return target;
    const next = target + (current - target) * Math.exp(-elapsed / tau);
    return Math.abs(target - next) < epsilon ? target : next;
  }

  // The document position the timeline points at: the top of the page at the start, the bottom at the end.
  const playhead = (scrollTop, maxScroll, viewport) => scrollTop + viewport * (maxScroll > 0 ? clamp01(scrollTop / maxScroll) : 0);

  // How much of each span ({ top, height }) lies above the playhead, 0..1.
  const fills = (point, spans) => spans.map(span => clamp01((point - span.top) / Math.max(1, span.height)));

  // The last span the playhead has reached, or -1 when there are none.
  const spanAt = (point, spans) => spans.reduce((found, span, index) => point >= span.top ? index : found, spans.length ? 0 : -1);

  const api = Object.freeze({ clamp01, trackProgress, stepAt, beatAt, damp, playhead, fills, spanAt });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ScrollProgress = api;
})(typeof window === 'undefined' ? globalThis : window);

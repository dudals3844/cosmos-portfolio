'use strict';
(() => {
  const ns = 'http://www.w3.org/2000/svg';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-height: 539px)');

  function setup(story) {
    const board = story.querySelector('.listener-board');
    const svg = board.querySelector('.listener-links');
    const devices = [...board.querySelectorAll('.listener-icon')];
    const peers = [...board.querySelectorAll('.listener-vendor-icon')];
    const example = Number(story.dataset.example);
    function path(className) {
      const p = document.createElementNS(ns, 'path');
      p.setAttribute('class', className);
      svg.append(p);
      return p;
    }
    const links = [path('listener-wire'), path('listener-wire')];
    const manifold = path('listener-wire');
    const drops = peers.map(() => path('listener-wire'));
    const branch = path('listener-guide');
    const highlight = path('listener-active-path');
    const arrow = path('listener-packet');
    arrow.setAttribute('d', 'M -6 -4.4 L 5.5 0 L -6 4.4 L -3.5 0 Z');
    const route = [...links, branch];
    const endpoints = devices.map(el => el.parentElement).concat(peers[example].parentElement);
    let lengths = [];
    let progress = 0;

    function render() {
      if (!lengths.length) return;
      const still = reduced.matches || compact.matches || document.body.classList.contains('motion-paused');
      highlight.style.display = arrow.style.display = still ? 'none' : '';
      if (still) {
        endpoints.forEach(el => el.classList.remove('is-endpoint'));
        return;
      }
      const scaled = progress * 4;
      const step = Math.min(3, Math.floor(scaled));
      let segment = step;
      let offset = 0;
      const returning = step === 3;
      if (returning) {
        let distance = (4 - scaled) * lengths.reduce((a, b) => a + b, 0);
        segment = 0;
        while (segment < 2 && distance > lengths[segment]) distance -= lengths[segment++];
        offset = distance;
      } else {
        offset = (scaled - step) * lengths[segment];
      }
      const receiving = returning ? segment : segment + 1;
      endpoints.forEach((el, i) => el.classList.toggle('is-endpoint', i === receiving));
      const rail = route[segment];
      highlight.setAttribute('d', rail.getAttribute('d'));
      const distance = Math.min(lengths[segment] - 1, Math.max(1, offset));
      const point = rail.getPointAtLength(distance);
      const next = rail.getPointAtLength(distance + .75);
      const angle = Math.atan2(next.y - point.y, next.x - point.x) * 180 / Math.PI;
      arrow.setAttribute('transform', `translate(${point.x} ${point.y}) rotate(${angle + (returning ? 180 : 0)})`);
    }

    function layout() {
      const box = board.getBoundingClientRect();
      function bounds(element) {
        const r = element.getBoundingClientRect();
        return {x:r.x - box.x + r.width/2, y:r.y - box.y + r.height/2, top:r.top - box.top, bottom:r.bottom - box.top, left:r.left - box.left, right:r.right - box.left};
      }
      const [client, redis, broker] = devices.map(bounds);
      const targets = peers.map(bounds);
      // Broker fans out to the vendor column on its left through one vertical spine.
      const origin = broker.left - 4;
      const joint = (origin + targets[0].right) / 2;
      const draw = (line, d) => line.setAttribute('d', d);
      draw(links[0], `M ${client.left - 4} ${client.y} L ${redis.right + 4} ${redis.y}`);
      draw(links[1], `M ${redis.left - 4} ${redis.y} L ${broker.right + 4} ${broker.y}`);
      draw(manifold, `M ${origin} ${broker.y} H ${joint} M ${joint} ${targets[0].y} V ${targets.at(-1).y}`);
      targets.forEach((p, i) => draw(drops[i], `M ${joint} ${p.y} H ${p.right + 5}`));
      const dest = targets[example];
      draw(branch, `M ${origin} ${broker.y} H ${joint} V ${dest.y} H ${dest.right + 5}`);
      svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
      lengths = route.map(line => line.getTotalLength());
      render();
    }
    story.addEventListener('storyprogress', e => {progress = e.detail.progress; render();});
    const size = new ResizeObserver(layout);
    size.observe(board);
    devices.forEach(el => size.observe(el.parentElement));
    new MutationObserver(render).observe(document.body, {attributes:true, attributeFilter:['class']});
    reduced.addEventListener('change', render);
    compact.addEventListener('change', render);
    layout();
  }

  document.querySelectorAll('.listener-story[data-example]').forEach(setup);

  const cacheStory = document.querySelector('.cache-story');
  if (!cacheStory) return;
  const cacheBoard = cacheStory.querySelector('.cache-board');
  const cacheLinks = [...cacheBoard.querySelectorAll('[data-link]')];
  // Each row spans one caption. A beat without a link holds on the cache lookup or write.
  const cacheTrips = [
    [
      {link: 'cache', state: 'empty', leftward: true},
      {link: 'cache', state: 'miss'},
      {link: 'vendor', state: 'miss'},
      {link: 'vendor', state: 'miss', leftward: true, reply: true},
      {link: 'cache', state: 'miss', leftward: true, reply: true},
      {state: 'stored'}
    ],
    [
      {link: 'cache', state: 'stored', leftward: true},
      {state: 'hit'},
      {link: 'cache', state: 'hit', reply: true},
      {state: 'hit'}
    ]
  ];
  let cacheProgress = 0;
  function renderCache() {
    const still = reduced.matches || compact.matches || document.body.classList.contains('motion-paused');
    const step = Math.min(1, Math.floor(cacheProgress * 2));
    const trip = cacheTrips[step];
    const position = (cacheProgress * 2 - step) * trip.length;
    const index = Math.min(trip.length - 1, Math.floor(position));
    const beat = trip[index];
    cacheBoard.dataset.state = still ? 'stored' : beat.state;
    cacheBoard.classList.toggle('is-repeat', !still && step === 1);
    for (const link of cacheLinks) {
      const active = !still && link.dataset.link === beat.link;
      link.classList.toggle('is-active', active);
      link.classList.toggle('is-reply', active && !!beat.reply);
      link.classList.toggle('to-left', active && !!beat.leftward);
      if (active) link.style.setProperty('--travel', position - index);
    }
  }
  cacheStory.addEventListener('storyprogress', event => {
    cacheProgress = event.detail.progress;
    renderCache();
  });
  reduced.addEventListener('change', renderCache);
  compact.addEventListener('change', renderCache);
  new MutationObserver(renderCache).observe(document.body, {attributes: true, attributeFilter: ['class']});
  renderCache();
})();

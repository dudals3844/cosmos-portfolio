'use strict';
(() => {
  const ns = 'http://www.w3.org/2000/svg';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const halfTrip = 2300;

  function drawElement(parent, tag, className) {
    const element = document.createElementNS(ns, tag);
    element.setAttribute('class', className);
    parent.append(element);
    return element;
  }

  function connect(figure) {
    const map = figure.querySelector('.broker-map');
    const svg = map.querySelector('.broker-lines');
    const core = [...map.querySelector('.broker-core').children];
    const peers = [...map.querySelector('.broker-peers').children];
    const branches = peers.map(() => drawElement(svg, 'path', 'broker-wire'));
    const trunk = drawElement(svg, 'path', 'broker-wire');
    const packet = drawElement(svg, 'circle', 'broker-packet');
    packet.setAttribute('r', '4');
    let distances = [], stops = [], trunkLength = 0;
    let frame = 0, inView = false, startTime = null, target = -1;

    function layout() {
      const box = map.getBoundingClientRect();
      const center = element => {
        const rect = element.getBoundingClientRect();
        return { x: rect.left - box.left + rect.width / 2, y: rect.top - box.top + rect.height / 2 };
      };
      const [client, redis, broker] = core.map(center);
      trunk.setAttribute('d', `M ${client.x} ${client.y} L ${redis.x} ${redis.y} L ${broker.x} ${broker.y}`);
      trunkLength = trunk.getTotalLength();
      stops = [0, Math.hypot(redis.x - client.x, redis.y - client.y), trunkLength];
      distances = peers.map((peer, i) => {
        const end = center(peer);
        const mid = (broker.y + end.y) / 2;
        branches[i].setAttribute('d', `M ${broker.x} ${broker.y} V ${mid} H ${end.x} V ${end.y}`);
        return branches[i].getTotalLength();
      });
    }

    function tick(now) {
      if (startTime === null) startTime = now;
      const elapsed = now - startTime;
      const next = Math.floor(elapsed / (halfTrip * 2)) % peers.length;
      const phase = elapsed % (halfTrip * 2) / halfTrip;
      if (target !== next) {
        peers.forEach((peer, i) => {
          peer.classList.toggle('is-target', i === next);
          branches[i].classList.toggle('is-selected', i === next);
        });
        svg.insertBefore(branches[next], packet);
        target = next;
      }
      figure.classList.toggle('is-returning', phase >= 1);
      const progress = phase < 1 ? phase : 2 - phase;
      const position = progress * (trunkLength + distances[next]);
      const point = position <= trunkLength ? trunk.getPointAtLength(position) : branches[next].getPointAtLength(position - trunkLength);
      core.forEach((node, i) => {
        node.classList.toggle('is-transmitting', Math.abs(position - stops[i]) < trunkLength * .14);
      });
      packet.setAttribute('cx', point.x);
      packet.setAttribute('cy', point.y);
      frame = requestAnimationFrame(tick);
    }

    function sync() {
      const animate = inView && !document.hidden && !reduced.matches && !document.body.classList.contains('motion-paused');
      packet.style.display = animate ? '' : 'none';
      trunk.classList.toggle('is-selected', animate);
      if (animate && !frame) frame = requestAnimationFrame(tick);
      if (!animate) {
        cancelAnimationFrame(frame);
        frame = 0;
        startTime = null;
        target = -1;
        core.forEach(node => node.classList.remove('is-transmitting'));
        figure.classList.remove('is-returning');
        peers.forEach((peer, i) => { peer.classList.remove('is-target'); branches[i].classList.remove('is-selected'); });
      }
    }

    layout();
    new ResizeObserver(layout).observe(map);
    new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; sync(); }).observe(map);
    new MutationObserver(sync).observe(document.body, {attributes:true, attributeFilter:['class']});
    reduced.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    sync();
  }

  document.querySelectorAll('.broker-diagram').forEach(connect);
})();

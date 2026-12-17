'use strict';
// Ontology scene: the schema (TBox) is drawn first in the top band, then the data below it (ABox) is typed against
// it, linked only where the schema allows, explored from an idea's evidence paper along typed relations, and
// extended by one inferred relation. scroll-story.js sends the progress; this file draws a canvas frame from it,
// so scrolling back plays the scene in reverse. Labels stay in the HTML so i18n.js can translate them.
(() => {
  const scene = document.querySelector('.ontology-scroll');
  if (!scene) return;
  const visual = scene.querySelector('.ontology-visual');
  const canvas = visual.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const byData = name => Object.fromEntries([...visual.querySelectorAll(`[data-${name}]`)].map(el => [el.dataset[name], el]));
  const classes = byData('class'), props = byData('prop'), tags = byData('tag'), bands = byData('band');
  const captions = Number(scene.dataset.steps);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reduced.matches || document.body.classList.contains('motion-paused');
  // The still version shows the explored graph with its inferred relation (caption 6, before the hand-off).
  const STILL_AT = 5.4;
  // Share of the stage the schema band takes; the data sits below it.
  const BAND = .3;

  const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const ease = t => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;
  const mix = (p, q, t) => ({ x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t) });
  // Up for the first fifth of a phase, down for the last fifth: a relation glows while the search walks it.
  const live = t => clamp(t * 5) * clamp((1 - t) * 5);

  const COLOR = {
    paper: [144, 202, 219], passage: [194, 203, 179], idea: [189, 215, 151], concept: [201, 166, 216],
    neutral: [207, 216, 207], warm: [240, 215, 154], bad: [255, 141, 128],
  };
  const PROP_COLOR = { basis: COLOR.idea, source: COLOR.passage, about: COLOR.concept, cites: COLOR.paper };
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const tint = (c1, c2, t) => c1.map((v, i) => Math.round(lerp(v, c2[i], t)));

  // ---- Data (ABox): a seeded, made-up graph that follows the schema. ----
  let seed = 20261217;
  const rand = () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const nodes = [];
  const add = (type, x, y, z = (rand() - .5) * .16) => {
    const size = type === 'idea' ? 3.2 : type === 'concept' ? 2.6 : type === 'passage' ? 1.3 : 1 + rand() * 1.1;
    const node = { type, x, y, z, size, tw: rand() * 6.283, order: rand(), id: nodes.length };
    nodes.push(node);
    return node;
  };
  const disc = arm => {
    const r = .16 + .8 * Math.sqrt(rand());
    const th = arm * 2.094 + r * 2.5 + (rand() - .5) * .9;
    return [r * Math.cos(th), r * Math.sin(th)];
  };
  const d2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  const nearestOf = (a, pool, k) => pool.filter(b => b !== a).sort((p, q) => d2(a, p) - d2(a, q)).slice(0, k);
  const edges = [], keys = new Set();
  const link = (a, b, prop) => {
    const key = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`;
    if (keys.has(key)) return null;
    keys.add(key);
    const edge = { a, b, prop, order: rand() };
    edges.push(edge);
    return edge;
  };

  const papers = Array.from({ length: 36 }, (_, i) => add('paper', ...disc(i % 3)));
  const concepts = Array.from({ length: 6 }, (_, i) => add('concept', ...disc(i % 3)));
  papers.forEach(p => nearestOf(p, papers, rand() < .5 ? 2 : 1).forEach(q => link(p, q, 'cites')));
  papers.forEach(p => link(p, nearestOf(p, concepts, 1)[0], 'about'));
  // The evidence paper sits on the right of the disc; it cites its three nearest papers.
  const evidence = nearestOf({ x: .5, y: -.3, id: -1 }, papers, 1)[0];
  nearestOf(evidence, papers, 3).forEach(q => link(evidence, q, 'cites'));
  // Its concept is shared by a handful of nearby papers.
  const concept = edges.find(e => e.prop === 'about' && e.a === evidence).b;
  nearestOf(concept, papers, 5).forEach(p => link(p, concept, 'about'));

  const evPassage = add('passage', evidence.x + .1, evidence.y - .08);
  link(evPassage, evidence, 'source');
  const passages = [evPassage, ...papers.filter((p, i) => i % 3 === 0 && p !== evidence).slice(0, 11).map(paper => {
    const passage = add('passage', paper.x + (rand() - .5) * .16, paper.y + (rand() - .5) * .16);
    link(passage, paper, 'source');
    return passage;
  })];
  const ideaA = add('idea', evidence.x + .32, evidence.y - .2, .04);
  link(ideaA, evPassage, 'basis');
  link(ideaA, nearestOf(ideaA, passages.slice(1), 1)[0], 'basis');
  const ideaB = add('idea', -.74, .44, 0);
  nearestOf(ideaB, passages, 2).forEach(p => link(ideaB, p, 'basis'));
  // The relation the schema refuses: an idea cannot have a concept as its "source".
  const rejectTo = nearestOf(ideaB, concepts, 1)[0];

  // ---- The search: idea → passage → paper, then along "cites", then along "about" through the shared concept. ----
  const along = (n, prop) => edges.filter(e => e.prop === prop && (e.a === n || e.b === n)).map(e => ({ from: n, to: e.a === n ? e.b : e.a, prop }));
  const hop1 = along(evidence, 'cites');
  const seen = new Set([evidence, concept, ...hop1.map(h => h.to)]);
  const hop2 = along(concept, 'about').filter(h => !seen.has(h.to)).slice(0, 6);
  const visited = [evidence, ...hop1.map(h => h.to), concept, ...hop2.map(h => h.to)];
  const farthest = (list, from) => list.reduce((best, h) => d2(h.to, from) > d2(best.to, from) ? h : best, list[0]);
  const hop1Tag = hop1.length && farthest(hop1, evidence).to;
  const hop2Tag = hop2.length && farthest(hop2, evidence).to;

  // name: [caption, from, to] — the share of that caption's scroll the phase plays over (as in sandbox-scroll.js).
  const phases = {
    schema: [0, 0, .8],
    appear: [1, 0, .55], type: [1, .15, .95],
    link: [2, 0, .7], reject: [2, .45, .95],
    focus: [3, 0, .5], path: [3, .25, .95],
    hop1: [4, 0, .5], hop2: [4, .45, .95],
    infer: [5, 0, .4], synth: [5, .4, .72], handoff: [5, .7, .97],
  };
  const SCHEMA = [['basis', 'idea', 'passage'], ['source', 'passage', 'paper'], ['about', 'paper', 'concept']];

  let W = 0, H = 0, dpr = 1, pill = {}, progress = 0, visible = false, raf = 0;

  function measure() {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = visual.clientWidth;
    H = visual.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const box = visual.getBoundingClientRect();
    pill = Object.fromEntries(Object.entries(classes).map(([name, el]) => {
      const r = el.getBoundingClientRect();
      return [name, { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2, w: r.width, h: r.height }];
    }));
    kick();
  }

  function project(n, angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const x = n.x * c - n.y * s, y = n.x * s + n.y * c;
    const S = Math.min(W * .44, H * (1 - BAND) * .9);
    return { x: W / 2 + x * S, y: H * (BAND + (1 - BAND) / 2) + (y * .48 + n.z) * S, d: 1 + y * .2 };
  }

  function arrow(x1, y1, x2, y2, t, color, width, dash) {
    if (t <= 0) return;
    const x = lerp(x1, x2, t), y = lerp(y1, y2, t);
    ctx.setLineDash(dash || []);
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x, y); ctx.stroke();
    ctx.setLineDash([]);
    if (t > .95) {
      const a = Math.atan2(y2 - y1, x2 - x1);
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.lineTo(x - 7 * Math.cos(a - .45), y - 7 * Math.sin(a - .45));
      ctx.lineTo(x - 7 * Math.cos(a + .45), y - 7 * Math.sin(a + .45));
      ctx.fill();
    }
  }

  // A lit stretch of a relation with a bright head while it travels.
  function travel(p, q, raw, dashed) {
    const t = clamp(raw);
    if (t <= 0) return;
    const end = mix(p, q, t);
    ctx.setLineDash(dashed ? [4, 4] : []);
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(COLOR.warm, .22); ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(end.x, end.y); ctx.stroke();
    ctx.strokeStyle = rgba(COLOR.warm, .95); ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(end.x, end.y); ctx.stroke();
    ctx.setLineDash([]);
    if (t < 1) {
      const glow = ctx.createRadialGradient(end.x, end.y, 0, end.x, end.y, 12);
      glow.addColorStop(0, rgba([255, 247, 222], 1)); glow.addColorStop(1, rgba(COLOR.warm, 0));
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(end.x, end.y, 12, 0, 6.283); ctx.fill();
    }
  }

  function ring(p, r, t) {
    if (t <= 0 || t >= 1) return;
    ctx.strokeStyle = rgba(COLOR.warm, .85 * (1 - t)); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(p.x, p.y, r + 4 + 22 * t, 0, 6.283); ctx.stroke();
  }

  function shape(n, p, r, color, alpha) {
    const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4);
    halo.addColorStop(0, rgba(color, .32 * alpha)); halo.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 4, 0, 6.283); ctx.fill();
    ctx.fillStyle = rgba(color, alpha); ctx.strokeStyle = rgba(color, alpha); ctx.lineWidth = 1.3;
    ctx.beginPath();
    if (n.type === 'idea') {
      ctx.moveTo(p.x, p.y - r); ctx.lineTo(p.x + r, p.y); ctx.lineTo(p.x, p.y + r); ctx.lineTo(p.x - r, p.y); ctx.closePath(); ctx.fill();
    } else if (n.type === 'concept') {
      ctx.arc(p.x, p.y, r, 0, 6.283); ctx.stroke();
      ctx.beginPath(); ctx.arc(p.x, p.y, r * .35, 0, 6.283); ctx.fill();
    } else if (n.type === 'passage') {
      ctx.rect(p.x - r, p.y - r * .7, r * 2, r * 1.4); ctx.fill();
    } else {
      ctx.arc(p.x, p.y, r, 0, 6.283); ctx.fill();
    }
  }

  function place(key, p, opacity) {
    const el = tags[key];
    if (!el) return;
    const shown = p && p.y > BAND * H + 14 && p.y < H - 6 ? clamp(opacity) : 0;
    el.style.opacity = shown.toFixed(3);
    if (!shown) return;
    // A long label near the edge slides inward instead of being cut by the stage.
    const half = el.offsetWidth / 2 + 4;
    const x = Math.max(half, Math.min(W - half, p.x));
    el.style.transform = `translate(${x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, calc(-100% - 10px))`;
  }

  function render(time) {
    if (!W || !H) return;
    const moving = !still();
    const at = moving ? progress * captions : STILL_AT;
    const ph = Object.fromEntries(Object.entries(phases).map(([name, [c, from, to]]) => [name, clamp((at - c - from) / (to - from))]));
    const angle = .5 + at * .1;
    const base = new Map(nodes.map(n => [n, project(n, angle)]));
    const centre = { x: W / 2, y: H * (BAND + (1 - BAND) / 2) };
    const avg = (list, map) => list.reduce((s, n) => { const p = map.get(n); return { x: s.x + p.x / list.length, y: s.y + p.y / list.length }; }, { x: 0, y: 0 });

    // Camera: close in on the idea and its paper, pull back over the explored area, return for the hand-off.
    const focus = ease(ph.focus), explore = ease(clamp((at - 4) / .9)), synth = ease(ph.synth), handoff = ease(ph.handoff);
    let F = mix(centre, avg([ideaA, evidence], base), focus), Z = lerp(1, 1.75, focus);
    F = mix(F, avg(visited, base), explore); Z = lerp(Z, 1.3, explore);
    F = mix(F, centre, handoff); Z = lerp(Z, 1, handoff);

    const pos = new Map();
    const appear = new Map(), typed = new Map();
    nodes.forEach(n => {
      const b = base.get(n);
      const a = clamp(ph.appear * 1.8 - n.order * .8);
      appear.set(n, a);
      typed.set(n, clamp(ph.type * 1.6 - n.order * .6));
      // Untyped data drifts in from the left, where the paper search was.
      pos.set(n, { x: (b.x - F.x) * Z + centre.x - (1 - ease(a)) * W * .08, y: (b.y - F.y) * Z + centre.y, d: b.d });
    });
    const groupCentre = avg(visited, pos);
    let hyp = { x: groupCentre.x, y: Math.min(H * .9, groupCentre.y + H * .16) };
    hyp = mix(hyp, { x: W / 2, y: H * 1.1 }, handoff);
    visited.forEach(n => { const p = pos.get(n); pos.set(n, { ...mix(p, hyp, synth * .14), d: p.d }); });

    // Which nodes the search has reached, and the ring each one sends out as it is reached.
    const lit = new Map(), rings = [];
    const reach = (n, raw) => { lit.set(n, Math.max(lit.get(n) || 0, clamp((raw - .9) * 10))); if (raw > 1) rings.push([n, (raw - 1) / .4]); };
    reach(ideaA, ph.focus * 2);
    const pathA = ph.path * 2, pathB = ph.path * 2 - 1;
    reach(evPassage, pathA); reach(evidence, pathB);
    const stagger = (list, i, t) => t * 1.4 - i * (.4 / Math.max(1, list.length - 1));
    hop1.forEach((h, i) => reach(h.to, stagger(hop1, i, ph.hop1)));
    const toConcept = ph.hop2 * 3.2;
    reach(concept, toConcept);
    const fromConcept = clamp((ph.hop2 - .3) / .7);
    hop2.forEach((h, i) => reach(h.to, stagger(hop2, i, fromConcept)));
    const dim = 1 - .6 * focus * (1 - handoff * .7);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const nebula = ctx.createRadialGradient(centre.x, centre.y, 0, centre.x, centre.y, W * .5);
    nebula.addColorStop(0, 'rgba(70,96,96,.16)'); nebula.addColorStop(1, 'rgba(8,10,16,0)');
    ctx.fillStyle = nebula; ctx.fillRect(0, BAND * H, W, H);

    // ---- Schema band ----
    const schemaIn = i => clamp(ph.schema * 1.6 - i * .2);
    Object.values(classes).forEach((el, i) => { el.style.opacity = schemaIn(i).toFixed(3); });
    bands.schema.style.opacity = schemaIn(0).toFixed(3);
    bands.data.style.opacity = clamp(ph.appear * 2).toFixed(3);
    ctx.setLineDash([2, 6]); ctx.strokeStyle = 'rgba(184,210,189,.25)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, BAND * H); ctx.lineTo(W * clamp(ph.schema * 1.4), BAND * H); ctx.stroke();
    ctx.setLineDash([]);
    const hot = {
      basis: live(clamp(ph.path * 2)), source: live(clamp(ph.path * 2 - 1)),
      cites: live(ph.hop1), about: live(ph.hop2),
    };
    SCHEMA.forEach(([prop, from, to], i) => {
      const a = pill[from], b = pill[to];
      if (!a || !b) return;
      const t = schemaIn(i + 1);
      const color = hot[prop] > .05 ? rgba(tint(PROP_COLOR[prop], COLOR.warm, hot[prop]), .95) : rgba(PROP_COLOR[prop], .7);
      arrow(a.x + a.w / 2 + 4, a.y, b.x - b.w / 2 - 4, b.y, t, color, 1.3 + hot[prop] * 1.2);
      props[prop].style.opacity = t.toFixed(3);
      props[prop].classList.toggle('is-hot', hot[prop] > .3);
    });
    // "cites" runs from a paper to a paper: a loop over the class.
    const paperPill = pill.paper;
    if (paperPill) {
      const t = schemaIn(4), h = hot.cites;
      ctx.strokeStyle = h > .05 ? rgba(tint(COLOR.paper, COLOR.warm, h), .95) : rgba(COLOR.paper, .7);
      ctx.lineWidth = 1.3 + h * 1.2;
      const top = paperPill.y - paperPill.h / 2;
      ctx.beginPath();
      ctx.ellipse(paperPill.x, top, paperPill.w * .32, 13, 0, Math.PI, Math.PI + Math.PI * t);
      ctx.stroke();
      props.cites.style.opacity = t.toFixed(3);
      props.cites.classList.toggle('is-hot', h > .3);
    }
    // The inferred property: basis then source gives an idea its source paper.
    if (pill.idea && pill.paper) {
      const a = pill.idea, b = pill.paper, t = ph.infer;
      if (t > 0) {
        const x1 = a.x, y1 = a.y + a.h / 2 + 3, x2 = b.x, y2 = b.y + b.h / 2 + 3;
        const cx = (x1 + x2) / 2, cy = BAND * H * 1.02;
        ctx.setLineDash([4, 4]); ctx.strokeStyle = rgba(COLOR.warm, .9); ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(x1, y1);
        for (let s = 1; s <= 24 * t; s++) {
          const u = s / 24;
          ctx.lineTo((1 - u) ** 2 * x1 + 2 * (1 - u) * u * cx + u * u * x2, (1 - u) ** 2 * y1 + 2 * (1 - u) * u * cy + u * u * y2);
        }
        ctx.stroke(); ctx.setLineDash([]);
      }
      props.derived.style.opacity = t.toFixed(3);
    }

    // ---- Data band ----
    ctx.save();
    ctx.beginPath(); ctx.rect(0, BAND * H + 1, W, H); ctx.clip();
    // rdf:type: each node reaches up to its class as it is typed.
    nodes.forEach(n => {
      const t = typed.get(n), cls = pill[n.type];
      if (!cls || t <= 0 || t >= 1) return;
      const p = pos.get(n);
      ctx.strokeStyle = rgba(COLOR[n.type], .3 * Math.sin(Math.PI * t));
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(lerp(p.x, cls.x, .5), BAND * H); ctx.stroke();
    });
    ctx.restore();
    // The type lines carry on through the band to the class itself.
    nodes.forEach(n => {
      const t = typed.get(n), cls = pill[n.type];
      if (!cls || t <= 0 || t >= 1) return;
      const p = pos.get(n);
      ctx.strokeStyle = rgba(COLOR[n.type], .3 * Math.sin(Math.PI * t));
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(lerp(p.x, cls.x, .5), BAND * H); ctx.lineTo(cls.x, cls.y + cls.h / 2 + 2); ctx.stroke();
    });

    ctx.save();
    ctx.beginPath(); ctx.rect(0, BAND * H + 1, W, H); ctx.clip();
    // Relations, coloured by the property they use.
    edges.forEach(e => {
      const t = clamp(ph.link * 1.7 - e.order * .7);
      if (t <= 0) return;
      const p = pos.get(e.a), q = pos.get(e.b), end = mix(p, q, t);
      const a = .32 * Math.min(appear.get(e.a), appear.get(e.b)) * dim * (1 - synth * .5);
      ctx.strokeStyle = rgba(PROP_COLOR[e.prop], a); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(end.x, end.y); ctx.stroke();
    });
    // The refused relation: it reaches halfway, breaks, and falls away.
    const r = ph.reject;
    let rejectPoint = null;
    if (r > 0 && r < 1) {
      const p = pos.get(ideaB), q = pos.get(rejectTo);
      const reachOut = clamp(r / .4) * .55, fade = 1 - clamp((r - .45) / .55);
      const shake = r > .4 ? Math.sin(r * 90) * 3 * fade : 0;
      const end = mix(p, q, reachOut);
      rejectPoint = { x: end.x + shake, y: end.y };
      ctx.setLineDash([3, 3]); ctx.strokeStyle = rgba(COLOR.bad, .9 * fade); ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(rejectPoint.x, rejectPoint.y); ctx.stroke(); ctx.setLineDash([]);
      if (r > .38) {
        ctx.strokeStyle = rgba(COLOR.bad, fade); ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(rejectPoint.x - 5, rejectPoint.y - 5); ctx.lineTo(rejectPoint.x + 5, rejectPoint.y + 5);
        ctx.moveTo(rejectPoint.x + 5, rejectPoint.y - 5); ctx.lineTo(rejectPoint.x - 5, rejectPoint.y + 5);
        ctx.stroke();
      }
    }
    // The search, walking only typed relations.
    const fadeTrail = 1 - synth * .6;
    ctx.globalAlpha = fadeTrail;
    travel(pos.get(ideaA), pos.get(evPassage), pathA);
    travel(pos.get(evPassage), pos.get(evidence), pathB);
    hop1.forEach((h, i) => travel(pos.get(h.from), pos.get(h.to), stagger(hop1, i, ph.hop1)));
    travel(pos.get(evidence), pos.get(concept), toConcept);
    hop2.forEach((h, i) => travel(pos.get(concept), pos.get(h.to), stagger(hop2, i, fromConcept)));
    ctx.globalAlpha = 1;
    // A wavefront marks how far the search has spread.
    const wave = clamp((at - 4) / .95);
    if (wave > 0 && wave < 1) {
      const e = pos.get(evidence);
      ctx.strokeStyle = rgba(COLOR.warm, .18 * (1 - wave)); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(e.x, e.y, 20 + wave * Math.min(W, H) * .45 * Z, 0, 6.283); ctx.stroke();
    }
    // The inferred relation in the data: the idea's source paper, found without a stored link.
    let derivedPoint = null;
    if (ph.infer > 0) {
      const p = pos.get(ideaA), q = pos.get(evidence);
      const c = { x: (p.x + q.x) / 2 + (q.y - p.y) * .35, y: (p.y + q.y) / 2 - (q.x - p.x) * .35 };
      const steps = Math.ceil(30 * ph.infer);
      ctx.setLineDash([4, 4]); ctx.strokeStyle = rgba(COLOR.warm, .95 * (1 - handoff)); ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(p.x, p.y);
      for (let s = 1; s <= steps; s++) {
        const u = s / 30;
        ctx.lineTo((1 - u) ** 2 * p.x + 2 * (1 - u) * u * c.x + u * u * q.x, (1 - u) ** 2 * p.y + 2 * (1 - u) * u * c.y + u * u * q.y);
      }
      ctx.stroke(); ctx.setLineDash([]);
      derivedPoint = { x: .25 * p.x + .5 * c.x + .25 * q.x, y: .25 * p.y + .5 * c.y + .25 * q.y };
    }
    // Everything the search gathered pours into one hypothesis.
    if (synth > 0) {
      visited.forEach((n, i) => {
        const p = pos.get(n), t = clamp(synth * 1.4 - i * .02), end = mix(p, hyp, t);
        ctx.strokeStyle = rgba(COLOR.warm, .4 * (1 - handoff)); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(end.x, end.y); ctx.stroke();
      });
      const g = ctx.createRadialGradient(hyp.x, hyp.y, 0, hyp.x, hyp.y, 30);
      g.addColorStop(0, rgba([255, 247, 222], synth)); g.addColorStop(.3, rgba(COLOR.warm, .6 * synth)); g.addColorStop(1, rgba(COLOR.warm, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(hyp.x, hyp.y, 30, 0, 6.283); ctx.fill();
    }
    // Nodes, coloured by class once typed, warm once the search reaches them.
    nodes.forEach(n => {
      const a = appear.get(n);
      if (a <= 0) return;
      const l = lit.get(n) || 0;
      const twinkle = moving ? .82 + .18 * Math.sin(time * .0016 + n.tw) : 1;
      const color = tint(tint(COLOR.neutral, COLOR[n.type], typed.get(n)), COLOR.warm, l);
      const alpha = a * twinkle * Math.max(dim, l) * (n === ideaB || n === rejectTo ? Math.max(dim, live(ph.reject)) : 1);
      const p = pos.get(n);
      shape(n, p, n.size * p.d * (1 + (Z - 1) * .4) * (1 + l * .35), color, alpha);
    });
    rings.forEach(([n, t]) => ring(pos.get(n), n.size * 2, t));
    ctx.restore();

    // ---- Labels that follow the data ----
    place('idea', pos.get(ideaA), clamp(ph.focus * 2) * (1 - ph.synth));
    place('passage', pos.get(evPassage), live(clamp(ph.path * 1.6 - .1)));
    place('evidence', pos.get(evidence), clamp(pathB * 3 - 2) * (1 - ph.synth));
    place('hop1', hop1Tag && pos.get(hop1Tag), clamp(ph.hop1 * 2.5 - 1.2) * (1 - ph.synth));
    place('concept', pos.get(concept), live(clamp(ph.hop2 * 1.4)));
    place('hop2', hop2Tag && pos.get(hop2Tag), clamp(ph.hop2 * 2.5 - 1.3) * (1 - ph.synth));
    place('reject', rejectPoint, r > .38 ? 1 - clamp((r - .5) / .5) : 0);
    // Below its curve: above it sits the idea's own label.
    place('derived', derivedPoint && { x: derivedPoint.x, y: derivedPoint.y + 42 }, ph.infer * (1 - ph.synth));
    place('hyp', hyp, clamp(synth * 2.2 - .6));
  }

  const frame = time => { raf = 0; render(time); if (visible && !still()) raf = requestAnimationFrame(frame); };
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  scene.addEventListener('storyprogress', ({ detail }) => { progress = detail.progress; kick(); });
  const watch = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; kick(); });
  watch.observe(visual);
  const sizes = new ResizeObserver(measure);
  sizes.observe(visual);
  // Translated class names change width without resizing the stage.
  window.addEventListener('portfoliolanguagechange', measure);
  reduced.addEventListener('change', kick);
  const motionSwitch = new MutationObserver(kick);
  motionSwitch.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  if (document.fonts) document.fonts.ready.then(measure);
})();

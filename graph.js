// ============================================
// WORK MAP
// The home page graph. Four regions, one node per case study or
// artwork, placed between the regions it belongs to by weight. Data is
// written into the page at build time from content/ (see the
// graphItems filter in eleventy.config.js), so nothing is fetched.
// The map starts hidden and is only shown once it has drawn, so a
// failed script leaves the plain case study list as the whole section.
// ============================================
(function () {
  const root = document.getElementById('work-map');
  const dataEl = document.getElementById('work-map-data');
  if (!root || !dataEl || typeof d3 === 'undefined') return;

  let ITEMS;
  try { ITEMS = JSON.parse(dataEl.textContent); } catch (e) { return; }

  const REGIONS = [
    { id: 'uiux', name: 'UI/UX' },
    { id: 'programming', name: 'Programming' },
    { id: 'illustration', name: 'Illustration' },
    { id: 'gaming', name: 'Gaming' }
  ];
  const regionName = id => (REGIONS.find(r => r.id === id) || { name: id }).name;
  const shortTitle = t => String(t).split(',')[0];
  const TYPE_LABEL = { 'case-study': 'Case study', artwork: 'Artwork', game: 'Game', experiment: 'Experiment' };

  // Keep only real region weights, and drop items that have none.
  ITEMS = ITEMS.map(d => {
    const regions = {};
    for (const [k, w] of Object.entries(d.regions || {})) if (REGIONS.some(r => r.id === k) && w > 0) regions[k] = +w;
    return Object.assign({}, d, { regions });
  }).filter(d => Object.keys(d.regions).length);
  if (!ITEMS.length) return;

  // Two layouts: a wide 2x2 grid, and a taller one for phones so the
  // labels keep a readable size once the SVG is scaled down.
  const LAYOUTS = {
    wide:   { W: 820, H: 690, R: 135, anchor: { uiux: [235, 180], programming: [585, 180], illustration: [235, 470], gaming: [585, 470] } },
    narrow: { W: 400, H: 560, R: 92,  anchor: { uiux: [104, 165], programming: [296, 165], illustration: [104, 395], gaming: [296, 395] } }
  };

  const mapEl = root.querySelector('.work-map-canvas');
  const card = root.querySelector('.work-map-card');
  const chips = root.querySelectorAll('.work-map-chip');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Links between related items, each pair once.
  const ids = new Set(ITEMS.map(d => d.id));
  const linkPairs = [];
  ITEMS.forEach(d => (d.related || []).forEach(r => {
    if (ids.has(r) && d.id < r) linkPairs.push({ s: d.id, t: r });
  }));
  // Region to region bands, weighted by how many items sit in both.
  const bands = [];
  REGIONS.forEach((a, i) => REGIONS.slice(i + 1).forEach(b => {
    const n = ITEMS.filter(d => d.regions[a.id] && d.regions[b.id]).length;
    if (n) bands.push({ a: a.id, b: b.id, n });
  }));
  const neighbours = id => {
    const s = new Set([id]);
    linkPairs.forEach(l => { if (l.s === id) s.add(l.t); if (l.t === id) s.add(l.s); });
    return s;
  };

  let selected = ITEMS[0].id, filter = 'all', current = null, sim = null;
  let nodeSel, linkSel, regSel, bandSel;

  function draw(kind) {
    current = kind;
    const { W, H, R, anchor } = LAYOUTS[kind];
    if (sim) sim.stop();
    mapEl.innerHTML = '';

    const svg = d3.select(mapEl).append('svg')
      .attr('viewBox', `0 0 ${W} ${H}`)
      .attr('aria-label', 'Map of my work across UI/UX, programming, illustration and gaming. The same work is listed below.');

    bandSel = svg.append('g').selectAll('path').data(bands).join('path')
      .attr('class', 'wm-band')
      .attr('d', p => `M${anchor[p.a]}L${anchor[p.b]}`)
      .attr('stroke-width', p => 6 + p.n * 7);

    regSel = svg.append('g').selectAll('g').data(REGIONS).join('g').attr('class', 'wm-region');
    regSel.append('circle').attr('class', 'wm-region-fill').attr('cx', d => anchor[d.id][0]).attr('cy', d => anchor[d.id][1]).attr('r', R);
    regSel.append('circle').attr('class', 'wm-region-ring').attr('cx', d => anchor[d.id][0]).attr('cy', d => anchor[d.id][1]).attr('r', R);
    const above = d => anchor[d.id][1] < H / 2;
    regSel.append('text').attr('class', 'wm-region-label').attr('text-anchor', 'middle')
      .attr('x', d => anchor[d.id][0]).attr('y', d => above(d) ? anchor[d.id][1] - R - 24 : anchor[d.id][1] + R + 24)
      .text(d => d.name);
    regSel.append('text').attr('class', 'wm-region-count').attr('text-anchor', 'middle')
      .attr('x', d => anchor[d.id][0]).attr('y', d => above(d) ? anchor[d.id][1] - R - 8 : anchor[d.id][1] + R + 40)
      .text(d => {
        const n = ITEMS.filter(i => i.regions[d.id]).length;
        return n ? `${n} piece${n === 1 ? '' : 's'}` : 'Coming soon';
      });

    // Each item is pulled toward the weighted centre of its regions.
    const nodes = ITEMS.map(d => {
      let x = 0, y = 0, t = 0;
      for (const [r, w] of Object.entries(d.regions)) { x += anchor[r][0] * w; y += anchor[r][1] * w; t += w; }
      return Object.assign({}, d, { tx: x / t, ty: y / t, x: x / t + (Math.random() - .5), y: y / t + (Math.random() - .5) });
    });
    const links = linkPairs.map(l => ({ source: l.s, target: l.t }));
    const size = kind === 'wide' ? 16 : 12;

    linkSel = svg.append('g').selectAll('path').data(links).join('path').attr('class', 'wm-link');
    nodeSel = svg.append('g').selectAll('g').data(nodes).join('g')
      .attr('class', 'wm-node').attr('tabindex', 0).attr('role', 'button')
      .attr('aria-label', d => `${shortTitle(d.title)}, ${Object.keys(d.regions).map(regionName).join(' and ')}`);
    nodeSel.append('circle').attr('class', 'wm-node-ring').attr('r', size);
    nodeSel.append('circle').attr('class', 'wm-node-core').attr('r', size / 3.2);
    nodeSel.append('text').attr('y', size + 15).attr('text-anchor', 'middle').text(d => shortTitle(d.title));

    sim = d3.forceSimulation(nodes)
      .force('link', d3.forceLink(links).id(d => d.id).distance(kind === 'wide' ? 90 : 60).strength(.12))
      .force('x', d3.forceX(d => d.tx).strength(.35))
      .force('y', d3.forceY(d => d.ty).strength(.35))
      .force('collide', d3.forceCollide(size + (kind === 'wide' ? 46 : 30)).strength(1))
      .on('tick', () => {
        nodes.forEach(d => { d.x = Math.max(40, Math.min(W - 40, d.x)); d.y = Math.max(30, Math.min(H - 40, d.y)); });
        linkSel.attr('d', l => `M${l.source.x},${l.source.y}L${l.target.x},${l.target.y}`);
        nodeSel.attr('transform', d => `translate(${d.x},${d.y})`);
      });
    if (reduceMotion) { sim.stop(); for (let i = 0; i < 300; i++) sim.tick(); sim.on('tick')(); }

    nodeSel.call(d3.drag()
      .on('start', (e, d) => { if (!e.active) sim.alphaTarget(.25).restart(); d.fx = d.x; d.fy = d.y; })
      .on('drag', (e, d) => { d.fx = e.x; d.fy = e.y; })
      .on('end', (e, d) => { if (!e.active) sim.alphaTarget(0); d.fx = null; d.fy = null; }));
    nodeSel.on('click', (e, d) => select(d.id))
      .on('keydown', (e, d) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(d.id); } })
      .on('mouseenter focus', (e, d) => highlight(d.id))
      .on('mouseleave blur', () => highlight(selected));

    highlight(selected);
  }

  function highlight(id) {
    const nb = neighbours(id);
    const inFilter = d => filter === 'all' || !!d.regions[filter];
    nodeSel.classed('is-dim', d => !inFilter(d) || (filter === 'all' && !nb.has(d.id)))
      .classed('is-active', d => d.id === selected);
    linkSel.classed('is-lit', l => filter === 'all' && (l.source.id === id || l.target.id === id))
      .classed('is-dim', l => filter === 'all'
        ? !(l.source.id === id || l.target.id === id)
        : !(inFilter(l.source) && inFilter(l.target)));
    regSel.classed('is-dim', d => filter !== 'all' && d.id !== filter);
    bandSel.classed('is-dim', p => filter !== 'all' && p.a !== filter && p.b !== filter);
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  const localPath = p => (p && !/^(https?:)?\/\//.test(p) ? p.replace(/^\//, '') : p);

  function select(id) {
    selected = id;
    const d = ITEMS.find(x => x.id === id);
    card.replaceChildren();
    if (d.thumb) {
      const img = el('img', 'work-map-thumb');
      img.src = localPath(d.thumb); img.alt = ''; img.loading = 'lazy';
      card.append(img);
    }
    card.append(el('span', 'work-map-kind', [TYPE_LABEL[d.type] || d.type, d.year].filter(Boolean).join(' · ')));
    card.append(el('h3', 'work-map-title', shortTitle(d.title)));
    const regs = el('div', 'work-map-regions');
    Object.keys(d.regions).sort((a, b) => d.regions[b] - d.regions[a]).forEach(r => regs.append(el('span', null, regionName(r))));
    card.append(regs);
    if (d.summary) card.append(el('p', 'work-map-summary', d.summary));
    const rel = [...neighbours(id)].filter(x => x !== id).map(x => shortTitle(ITEMS.find(i => i.id === x).title));
    if (rel.length) card.append(el('p', 'work-map-kind', 'Connected to ' + rel.join(', ')));
    if (d.url) {
      const a = el('a', 'project-link', d.type === 'case-study' ? 'View Case Study' : 'View');
      a.href = localPath(d.url);
      if (/^(https?:)?\/\//.test(d.url)) { a.target = '_blank'; a.rel = 'noopener'; }
      card.append(a);
    }
    highlight(id);
  }

  chips.forEach(b => b.addEventListener('click', () => {
    filter = b.dataset.region;
    chips.forEach(c => c.setAttribute('aria-pressed', String(c === b)));
    highlight(selected);
  }));

  const pick = () => (mapEl.clientWidth || root.clientWidth) < 560 ? 'narrow' : 'wide';
  root.hidden = false;
  draw(pick());
  select(selected);

  let t;
  window.addEventListener('resize', () => {
    clearTimeout(t);
    t = setTimeout(() => { const k = pick(); if (k !== current) draw(k); }, 150);
  });
})();

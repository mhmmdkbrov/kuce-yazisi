// Street-writing search engine. Runs in a Web Worker and in Node.
// 1. slide the text over the whole city and score it against streets of matching direction
// 2. snap the corners of the best placements to real junctions and route between them
// 3. measure how closely the finished route follows the intended shape
(function (root) {
const KX = 111320 * Math.cos(40.375 * Math.PI / 180), KY = 110950;
let LON0 = 49.76, LAT0 = 40.29, MID = [49.849, 40.377]; // set per region
const setRegion = r => { LON0 = r.box[0]; LAT0 = r.box[1]; MID = r.center; };
const toLL = (x, y) => [LON0 + x / KX, LAT0 + y / KY];
const toXY = (lon, lat) => [(lon - LON0) * KX, (lat - LAT0) * KY];

// Street classes: 0 motorway/trunk, 1 primary, 2 secondary+tertiary, 3 residential,
// 4 courtyard street, 5 service, 6 footpath/pedestrian, 7 steps. Flags: 1 one-way, 2 bridge,
// 4 no walking, 8 no cycling, 16 path open to bikes, 32 one-way does not apply to bikes.
const MODES = {
  walk: { kmh: 4.8, cost: [0, 1.25, 1.05, 1, 1, 1.15, 1, 1.3], oneway: false },
  run:  { kmh: 9.5, cost: [0, 1.3, 1.05, 1, 1.05, 1.2, 1, 0], oneway: false },
  bike: { kmh: 16, cost: [0, 1.35, 1, 1, 1.1, 1.3, 0, 0], oneway: true },
};

// Letters as polylines on a unit box. Several styles per sign where it helps.
const G = {
  0: ['0,0 0,1 1,1 1,0 0,0'], 1: ['.5,0 .5,1', '.5,0 .5,1 .15,.75'],
  2: ['0,1 1,1 1,.5 0,.5 0,0 1,0', '0,1 1,1 1,.6 0,0 1,0'],
  3: ['0,1 1,1 1,.5 1,0 0,0|1,.5 .2,.5'], 4: ['0,1 0,.5 1,.5|1,1 1,.5 1,0'],
  5: ['1,1 0,1 0,.5 1,.5 1,0 0,0'], 6: ['1,1 0,1 0,.5 0,0 1,0 1,.5 0,.5'],
  7: ['0,1 1,1 .3,0', '0,1 1,1 1,0'], 8: ['0,.5 0,1 1,1 1,.5 1,0 0,0 0,.5 1,.5'],
  9: ['0,0 1,0 1,.5 1,1 0,1 0,.5 1,.5'],
  A: ['0,0 0,.5 0,1 1,1 1,.5 1,0|0,.5 1,.5'], B: ['0,0 0,.5 0,1 .75,1 .75,.5 0,.5|.75,.5 1,.5 1,0 0,0'],
  C: ['1,1 0,1 0,0 1,0'], D: ['0,0 0,1 .7,1 1,.7 1,.3 .7,0 0,0'], E: ['1,1 0,1 0,.5 0,0 1,0|0,.5 .8,.5'],
  F: ['1,1 0,1 0,.5 0,0|0,.5 .8,.5'], G: ['1,1 0,1 0,0 1,0 1,.5 .5,.5'], H: ['0,0 0,.5 0,1|0,.5 1,.5|1,0 1,.5 1,1'],
  I: ['.5,0 .5,1'], J: ['1,1 1,0 0,0 0,.35'], K: ['0,0 0,.5 0,1|1,1 0,.5 1,0'], L: ['0,1 0,0 1,0'],
  M: ['0,0 0,1 .5,.45 1,1 1,0'], N: ['0,0 0,1 1,0 1,1'], O: ['0,0 0,1 1,1 1,0 0,0'],
  P: ['0,0 0,.5 0,1 1,1 1,.5 0,.5'], Q: ['0,0 0,1 1,1 1,0 0,0|.6,.4 1,0'], R: ['0,0 0,.5 0,1 1,1 1,.5 .5,.5 0,.5|.5,.5 1,0'],
  S: ['1,1 0,1 0,.5 1,.5 1,0 0,0'], T: ['0,1 .5,1 1,1|.5,1 .5,0'], U: ['0,1 0,0 1,0 1,1'], V: ['0,1 .5,0 1,1'],
  W: ['0,1 0,0 .5,.55 1,0 1,1'], X: ['0,0 .5,.5 1,1|0,1 .5,.5 1,0'], Y: ['0,1 .5,.5 1,1|.5,.5 .5,0'], Z: ['0,1 1,1 0,0 1,0'],
  // Azerbaijani letters. A route is one line, so dots and tails become short out-and-back strokes
  'Ə': ['0,1 1,1 1,.5 1,0 0,0 0,.5 1,.5'], 'Ö': ['0,0 0,1 .25,1 .75,1 1,1 1,0 0,0|.25,1 .25,1.27|.75,1 .75,1.27'],
  'Ü': ['0,1 0,0 1,0 1,1|0,1 .22,1.25|1,1 .78,1.25'], 'Ğ': ['1,1 .5,1 0,1 0,0 1,0 1,.5 .5,.5|.5,1 .22,1.27|.5,1 .78,1.27'],
  'Ş': ['1,1 0,1 0,.5 1,.5 1,0 .5,0 0,0|.5,0 .5,-.28'], 'Ç': ['1,1 0,1 0,0 .5,0 1,0|.5,0 .5,-.28'], 'İ': ['.5,0 .5,.66 .2,.83 .5,1 .8,.83 .5,.66'],
};
const GW = 0.62, GAP = 0.34;

function glyph(ch, style) {
  const src = G[ch][Math.min(style, G[ch].length - 1)], nodes = [], edges = [], id = {};
  for (const line of src.split('|')) {
    let prev = -1;
    for (const s of line.split(' ')) {
      if (!(s in id)) { id[s] = nodes.length; nodes.push(s.split(',').map(Number)); }
      if (prev >= 0) edges.push([prev, id[s]]);
      prev = id[s];
    }
  }
  return { nodes, edges };
}
// Shortest walks from node s that draw every edge, by end node
function walks(g, s) {
  const E = g.edges.length, full = (1 << E) - 1, N = g.nodes.length, best = new Map(), out = {};
  const len = g.edges.map(([a, b]) => Math.hypot((g.nodes[a][0] - g.nodes[b][0]) * GW, g.nodes[a][1] - g.nodes[b][1]));
  const q = [[0, s, 0, null]]; best.set(s, 0);
  while (q.length) {
    let m = 0; for (let i = 1; i < q.length; i++) if (q[i][0] < q[m][0]) m = i;
    const st = q[m]; q[m] = q[q.length - 1]; q.pop();
    const [c, n, mask] = st;
    if (c > best.get(mask * N + n) + 1e-9) continue;
    if (mask === full && !(n in out)) { const p = []; for (let t = st; t; t = t[3]) p.push(t[1]); out[n] = { c, p: p.reverse() }; if (Object.keys(out).length === N) break; }
    g.edges.forEach(([a, b], i) => {
      if (a !== n && b !== n) return;
      const k = a === n ? b : a, nm = mask | 1 << i, nc = c + len[i], key = nm * N + k;
      if (!best.has(key) || nc < best.get(key) - 1e-9) { best.set(key, nc); q.push([nc, k, nm, st]); }
    });
  }
  return out;
}
// The whole text as one connected walk; signs join along the base line or the top line
function layout(text, style) {
  const gs = [...text].map(c => glyph(c, style)), nodes = [], base = [], owner = [];
  let x = 0;
  gs.forEach((g, i) => {
    const xs = g.nodes.map(n => n[0]), lo = Math.min(...xs), hi = Math.max(...xs);
    base.push(nodes.length);
    for (const n of g.nodes) { nodes.push([(x + (n[0] - lo) * GW), n[1]]); owner.push(i); }
    x += (hi - lo) * GW + GAP;
  });
  const width = x - GAP;
  let st = gs[0].nodes.map((_, i) => ({ c: 0, at: i, path: [] })), ends;
  gs.forEach((g, gi) => {
    ends = [];
    for (const s of st) { const w = walks(g, s.at); for (const e in w) ends.push({ c: s.c + w[e].c, at: +e, path: s.path.concat(w[e].p.map(n => n + base[gi])) }); }
    const by = {}; for (const e of ends) if (!by[e.at] || e.c < by[e.at].c) by[e.at] = e;
    ends = Object.values(by);
    if (gi === gs.length - 1) return;
    const nx = gs[gi + 1], next = {};
    for (const e of ends) nx.nodes.forEach((n, j) => {
      const a = nodes[e.at + base[gi]], b = nodes[j + base[gi + 1]];
      if (Math.abs(a[1] - b[1]) > .01 || (a[1] !== 0 && a[1] !== 1)) return;
      const d = b[0] - a[0], c = e.c + d + 5 * Math.max(0, d - GAP);
      if (!next[j] || c < next[j].c) next[j] = { c, at: j, path: e.path };
    });
    // no shared line (rare shapes): allow any join at a high price
    if (!Object.keys(next).length) for (const e of ends) nx.nodes.forEach((n, j) => {
      const a = nodes[e.at + base[gi]], b = nodes[j + base[gi + 1]], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (!next[j] || e.c + 3 * d < next[j].c) next[j] = { c: e.c + 3 * d, at: j, path: e.path };
    });
    st = Object.values(next);
  });
  const best = ends.reduce((a, b) => a.c < b.c ? a : b), walk = best.path, seen = {}, edges = [];
  let L = 0;
  for (let i = 1; i < walk.length; i++) {
    const a = walk[i - 1], b = walk[i], k = Math.min(a, b) + '_' + Math.max(a, b);
    L += Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]);
    if (!seen[k]) { seen[k] = 1; edges.push([a, b, owner[a] !== owner[b] ? -1 : owner[a]]); }
  }
  return { nodes: nodes.map(n => [n[0] - width / 2, n[1] - .5]), edges, walk, L, width, count: gs.length };
}

// Two rows of text: the second row is walked from whichever end is nearer
function rows(words, style) {
  if (words.length === 1) return layout(words[0], style);
  const A = layout(words[0], style), B = layout(words[1], style), n = A.nodes.length, DY = 1.42, nodes = A.nodes.map(p => [p[0], p[1] + DY / 2]).concat(B.nodes.map(p => [p[0], p[1] - DY / 2]));
  const d = (a, b) => Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]); let best = null;
  for (const a of [A.walk, A.walk.slice().reverse()]) for (const b0 of [B.walk, B.walk.slice().reverse()]) { const b = b0.map(i => i + n), c = d(a[a.length - 1], b[0]); if (!best || c < best.c) best = { c, a, b }; }
  const { a, b, c } = best;
  return { nodes, edges: A.edges.concat([[a[a.length - 1], b[0], -1]], B.edges.map(e => [e[0] + n, e[1] + n, e[2] < 0 ? -1 : e[2] + A.count])), walk: a.concat(b), L: A.L + B.L + c, width: Math.max(A.width, B.width), count: A.count + B.count };
}
// Free shape: strokes are walked in order, joined end to start by the shortest hop
function strokes(list) {
  const nodes = [], id = {}, get = p => { const k = p[0].toFixed(3) + ',' + p[1].toFixed(3); if (!(k in id)) { id[k] = nodes.length; nodes.push([p[0], p[1]]); } return id[k]; };
  const left = list.map(s => s.map(get)); let walk = left.shift(); const joins = new Set(), D = (a, b) => Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]);
  while (left.length) {
    let b = null; left.forEach((s, i) => { for (const t of [s, s.slice().reverse()]) { const c = D(walk[walk.length - 1], t[0]); if (!b || c < b.c) b = { c, i, t }; } });
    // walk back along the last stroke when that is where the next one starts, so no extra line is drawn
    const back = walk.lastIndexOf(b.t[0]); if (b.c > 1e-6 && back >= 0) walk = walk.concat(walk.slice(back, -1).reverse()); else if (b.c > 1e-6) joins.add(walk[walk.length - 1] + '_' + b.t[0]);
    walk = walk.concat(walk[walk.length - 1] === b.t[0] ? b.t.slice(1) : b.t); left.splice(b.i, 1);
  }
  const xs = nodes.map(n => n[0]), ys = nodes.map(n => n[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), edges = [], seen = {}; let L = 0;
  for (let i = 1; i < walk.length; i++) { const a = walk[i - 1], b = walk[i], k = Math.min(a, b) + '_' + Math.max(a, b); L += D(a, b); if (!seen[k]) { seen[k] = 1; edges.push([a, b, joins.has(a + '_' + b) ? -1 : 0]); } }
  const real = edges.filter(e => e[2] >= 0), parts = Math.max(1, Math.min(4, real.length / 3 | 0)); real.forEach((e, i) => e[2] = Math.min(parts - 1, i * parts / real.length | 0));
  return { nodes: nodes.map(n => [n[0] - (x0 + x1) / 2, n[1] - (y0 + y1) / 2]), edges, walk, L, width: x1 - x0, count: parts, free: true };
}

const CELL = 15, BINS = 12;
class City {
  constructor(nodes, edges) {
    const n = nodes.length; this.n = n; this.X = new Float32Array(n); this.Y = new Float32Array(n);
    const m = p => toXY((p[0] + 4976000) / 1e5, (p[1] + 4029000) / 1e5);
    nodes.forEach((p, i) => { const q = m(p); this.X[i] = q[0]; this.Y[i] = q[1]; });
    this.E = edges.map(e => {
      const pts = [[this.X[e[2]], this.Y[e[2]]]];
      for (let i = 4; i < e.length; i += 2) pts.push(m([e[i], e[i + 1]]));
      pts.push([this.X[e[3]], this.Y[e[3]]]);
      let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      const u = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; }, z = pts.length - 1;
      return { c: e[0], f: e[1], a: e[2], b: e[3], pts, len, s: u(pts[0], pts[1]), t: u(pts[z - 1], pts[z]) };
    });
    this.maxX = 0; this.maxY = 0; for (let i = 0; i < n; i++) { this.maxX = Math.max(this.maxX, this.X[i]); this.maxY = Math.max(this.maxY, this.Y[i]); }
  }
  // Apply the rules of a travel mode, then rebuild the search tables
  prepare(mode, opt) {
    const key = mode + JSON.stringify(opt); if (this.key === key) return; this.key = key;
    const M = MODES[mode], bike = mode === 'bike', cost = M.cost.slice();
    if (opt.noPrimary) cost[1] = 0; if (opt.noService) cost[5] = 0; if (opt.steps === false) cost[7] = 0;
    this.cost = cost; this.oneway = M.oneway;
    const n = this.n, adj = Array.from({ length: n }, () => []), rad = Array.from({ length: n }, () => []);
    this.E.forEach((e, i) => {
      e.k = e.f & (bike ? 8 : 4) ? 0 : bike && e.c === 6 && e.f & 16 ? 1.05 : cost[e.c];
      if (!e.k || e.a === e.b) return;
      adj[e.a].push([i, e.b, 1]); rad[e.b].push(e.a);
      if (!(M.oneway && e.f & 1 && !(e.f & 32))) { adj[e.b].push([i, e.a, -1]); rad[e.a].push(e.b); }
    });
    // keep junctions that can be reached from the centre and can get back to it
    const flood = (g, s, pick) => { const v = new Uint8Array(n), q = [s]; v[s] = 1; while (q.length) for (const t of g[q.pop()]) { const k = pick(t); if (!v[k]) { v[k] = 1; q.push(k); } } return v; };
    let best = 0, ok = null; const [cx, cy] = toXY(...MID);
    const near = [...Array(n).keys()].filter(i => adj[i].length > 2).sort((a, b) => Math.hypot(this.X[a] - cx, this.Y[a] - cy) - Math.hypot(this.X[b] - cx, this.Y[b] - cy)).slice(0, 5);
    for (const s of near) { const f = flood(adj, s, t => t[1]), r = flood(rad, s, t => t); let c = 0; for (let i = 0; i < n; i++) c += f[i] &= r[i]; if (c > best) { best = c; ok = f; } }
    this.adj = adj; this.ok = ok; this.reach = best;
    // junction buckets
    this.bw = Math.ceil(this.maxX / 100) + 1; this.bk = new Map();
    for (let i = 0; i < n; i++) if (ok[i]) { const k = (this.Y[i] / 100 | 0) * this.bw + (this.X[i] / 100 | 0); let b = this.bk.get(k); if (!b) this.bk.set(k, b = []); b.push(i); }
    // distance to the nearest street, one table per direction
    const w = this.w = Math.ceil(this.maxX / CELL) + 2, h = this.h = Math.ceil(this.maxY / CELL) + 2;
    this.D = [];
    for (let b = 0; b < BINS; b++) this.D.push(new Uint8Array(w * h).fill(250));
    for (const e of this.E) {
      if (!e.k || !ok[e.a] || !ok[e.b]) continue;
      for (let i = 1; i < e.pts.length; i++) {
        const [x0, y0] = e.pts[i - 1], [x1, y1] = e.pts[i], L = Math.hypot(x1 - x0, y1 - y0), st = Math.max(1, Math.ceil(L / 8));
        if (L < 1) continue;
        const a = Math.atan2(y1 - y0, x1 - x0) / Math.PI * BINS, b0 = Math.round(a);
        for (let s = 0; s <= st; s++) {
          const k = ((y0 + (y1 - y0) * s / st) / CELL | 0) * w + ((x0 + (x1 - x0) * s / st) / CELL | 0);
          for (let q = -1; q <= 1; q++) this.D[((b0 + q) % BINS + BINS) % BINS][k] = 0;
        }
      }
    }
    for (const D of this.D) {
      for (let y = 1; y < h - 1; y++) for (let x = 1, k = y * w + 1; x < w - 1; x++, k++) {
        let v = D[k]; v = Math.min(v, D[k - 1] + 3, D[k - w] + 3, D[k - w - 1] + 4, D[k - w + 1] + 4); D[k] = v; }
      for (let y = h - 2; y > 0; y--) for (let x = w - 2, k = y * w + x; x > 0; x--, k--) {
        let v = D[k]; v = Math.min(v, D[k + 1] + 3, D[k + w] + 3, D[k + w + 1] + 4, D[k + w - 1] + 4); D[k] = v; }
    }
  }
}

const place = (p, n) => { const x = n[0] * p.h * p.w + n[1] * p.h * p.k, y = n[1] * p.h, c = Math.cos(p.r), s = Math.sin(p.r); return [p.x + x * c - y * s, p.y + x * s + y * c]; };

function samples(lay, p, per) {
  const out = [], q = { ...p, x: 0, y: 0 };
  for (const [a, b, o] of lay.edges) {
    const A = place(q, lay.nodes[a]), B = place(q, lay.nodes[b]), L = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.max(2, Math.round(L / per));
    const bin = ((Math.round(Math.atan2(B[1] - A[1], B[0] - A[0]) / Math.PI * BINS)) % BINS + BINS) % BINS;
    for (let i = 0; i < n; i++) out.push([A[0] + (B[0] - A[0]) * (i + .5) / n, A[1] + (B[1] - A[1]) * (i + .5) / n, bin, o < 0 ? .5 : 1]);
  }
  return out;
}
function chamfer(city, lay, p) {
  const s = samples(lay, p, Math.max(CELL * 1.5, p.h / 12)), { w, h, D } = city; let t = 0, W = 0; const cap = Math.max(12, p.h * .2 / CELL * 3);
  for (const [dx, dy, b, q] of s) { const x = (p.x + dx) / CELL | 0, y = (p.y + dy) / CELL | 0; t += q * (x < 1 || y < 1 || x >= w - 1 || y >= h - 1 ? cap * 2 : Math.min(cap, D[b][y * w + x])); W += q; }
  return t / W * CELL / 3 / p.h; // mean miss as a share of letter height
}

function coarse(city, lays, h0, say, box) {
  const { w, h, D } = city, T = 32, tw = Math.ceil(w / T), th = Math.ceil(h / T), tiles = Array.from({ length: tw * th }, () => null);
  const step = 3, rots = []; for (let r = -30; r <= 30; r += 5) rots.push(r * Math.PI / 180);
  const jobs = []; lays.forEach((lay, li) => { for (const sc of [.85, 1, 1.15]) for (const r of rots) jobs.push([lay, li, sc, r]); });
  jobs.forEach(([lay, li, sc, r], ji) => {
    const p = { x: 0, y: 0, h: h0 * sc, r, w: 1, k: 0 }, S = samples(lay, p, Math.max(CELL * 2, p.h / 5));
    // spread the order so that a bad fit is dropped early
    const o = S.map((_, i) => i).sort((a, b) => (a * 7919 % S.length) - (b * 7919 % S.length));
    const n = S.length, off = new Int32Array(n), bn = new Int32Array(n), cap = Math.max(12, p.h * .2 / CELL * 3 | 0);
    let mx = 0, my = 0;
    o.forEach((k, i) => { const dx = Math.round(S[k][0] / CELL), dy = Math.round(S[k][1] / CELL); off[i] = dy * w + dx; bn[i] = S[k][2]; mx = Math.max(mx, Math.abs(dx)); my = Math.max(my, Math.abs(dy)); });
    const pen = 1 + .25 * Math.abs(r) / .52, norm = pen / n * CELL / 3 / p.h;
    const [bx0, by0, bx1, by1] = box || [0, 0, w, h];
    for (let y = Math.max(my + 1, by0); y < Math.min(h - my - 1, by1); y += step) for (let x = Math.max(mx + 1, bx0); x < Math.min(w - mx - 1, bx1); x += step) {
      const ti = (y / T | 0) * tw + (x / T | 0), best = tiles[ti], lim = (best ? best.s : .2) / norm, k = y * w + x; let t = 0, i = 0;
      for (; i < n; i++) { const v = D[bn[i]][k + off[i]]; t += v < cap ? v : cap; if (t > lim) break; }
      if (i === n) tiles[ti] = { s: t * norm, li, p: { ...p, x: x * CELL, y: y * CELL } };
    }
    if (say && ji % 6 === 0) say(.05 + .5 * ji / jobs.length);
  });
  return tiles.filter(Boolean).sort((a, b) => a.s - b.s);
}
function climb(city, lay, p) {
  let s = chamfer(city, lay, p), d = { x: 40, y: 40, h: p.h * .05, r: .05, w: .08, k: .08 }; p = { ...p };
  const h0 = p.h;
  for (let it = 0; it < 7; it++) {
    for (const key in d) for (const sg of [-1, 1]) {
      const q = { ...p, [key]: p[key] + sg * d[key] };
      if (Math.abs(q.r) > .56 || q.w < .8 || q.w > 1.3 || Math.abs(q.k) > .22 || Math.abs(q.h / h0 - 1) > .15) continue;
      const v = chamfer(city, lay, q); if (v < s) { s = v; p = q; }
    }
    if (it % 2) for (const k in d) d[k] *= .55;
  }
  return { s, p };
}

// Best street path between two junctions that hugs the straight line between them
const TURN = 0.7; // price of a right-angle turn, in units of the tolerance: fewer stair steps
class Router {
  constructor(city) { this.c = city; this.g = new Float64Array(city.n).fill(Infinity); this.from = new Int32Array(city.n); this.fe = new Int32Array(city.n); this.cache = new Map(); }
  go(a, b, tol, max = Infinity, wide = 6.5) {
    const key = a * 1e6 + b, hit = this.cache.get(key); if (hit !== undefined && (hit === null || hit.e || hit.c >= max)) return hit;
    const { X, Y, adj, E } = this.c, ax = X[a], ay = Y[a], dx = X[b] - ax, dy = Y[b] - ay, L = Math.hypot(dx, dy);
    let res = null;
    if (a === b || L < 5) res = { c: tol * 40, e: [] };
    else {
      const ux = dx / L, uy = dy / L, dist = (x, y) => { const u = (x - ax) * ux + (y - ay) * uy, v = Math.abs((x - ax) * uy - (y - ay) * ux); return Math.hypot(v, u < 0 ? -u : u > L ? u - L : 0); };
      const dev = p => { let s = 0; for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]), m = Math.max(1, Math.ceil(l / 40)); for (let j = 0; j < m; j++) { const t = (j + .5) / m, d = dist(p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t) / tol; s += l / m * (1 + 2.5 * Math.min(d * d, 14)); } } return s; };
      const g = this.g, used = [a], H = [[0, a]], lim = wide * tol; g[a] = 0; this.fe[a] = 0;
      while (H.length) {
        const [f, n] = H[0], z = H.pop(); if (H.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= z[0]) break; H[i] = H[c]; i = c; } H[i] = z; }
        if (n === b) break; if (f > max) { res = { c: f }; break; }
        const gn = g[n]; if (f > gn + Math.hypot(X[b] - X[n], Y[b] - Y[n]) + 1e-3) continue;
        for (const [ei, m, dir] of adj[n]) {
          if (dist(X[m], Y[m]) > lim) continue;
          const e = E[ei]; let turn = 0;
          if (n !== a) { const q = this.fe[n], o = E[Math.abs(q) - 1], i = q > 0 ? o.t : o.s, j = dir > 0 ? e.s : e.t, dot = (q > 0 ? 1 : -1) * dir * (i[0] * j[0] + i[1] * j[1]); turn = tol * TURN * (1 - dot); }
          const ng0 = gn + turn + e.len * e.k; if (ng0 >= g[m]) continue;
          const ng = gn + turn + dev(e.pts) * e.k; if (ng >= g[m]) continue;
          if (g[m] === Infinity) used.push(m); g[m] = ng; this.from[m] = n; this.fe[m] = (ei + 1) * dir;
          const it = [ng + Math.hypot(X[b] - X[m], Y[b] - Y[m]), m]; let i = H.length; H.push(it); while (i) { const q = i - 1 >> 1; if (H[q][0] <= it[0]) break; H[i] = H[q]; i = q; } H[i] = it;
        }
      }
      if (!res && g[b] < Infinity) { const e = []; for (let n = b; n !== a; n = this.from[n]) e.push(this.fe[n]); res = { c: g[b], e: e.reverse() }; }
      for (const u of used) g[u] = Infinity;
    }
    this.cache.set(key, res); return res;
  }
}

function segDist(px, py, S) { let m = 1e9; for (const s of S) { const dx = s[2] - s[0], dy = s[3] - s[1], q = dx * dx + dy * dy, t = q ? Math.max(0, Math.min(1, ((px - s[0]) * dx + (py - s[1]) * dy) / q)) : 0, d = Math.hypot(px - s[0] - dx * t, py - s[1] - dy * t); if (d < m) m = d; } return m; }

function fit(city, router, lay, p, km) {
  const T = lay.nodes.map(n => place(p, n)), h = p.h, R = Math.min(h * .2, 260), tol = h * .055, N = T.length, wide = lay.free ? 3.6 : 6.5, most = lay.free ? 6 : 9, { X, Y, bk, bw, adj } = city;
  router.cache.clear();
  const cand = T.map(([x, y]) => {
    const c = [];
    for (let j = (y - R) / 100 | 0; j <= (y + R) / 100; j++) for (let i = (x - R) / 100 | 0; i <= (x + R) / 100; i++) for (const n of bk.get(j * bw + i) || []) { const d = Math.hypot(X[n] - x, Y[n] - y); if (d < R) c.push([d * (adj[n].length > 2 ? 1 : 1.5), n, d]); }
    // near ones, thinned so the choices are really different
    c.sort((a, b) => a[0] - b[0]); const o = []; for (const q of c) { if (o.every(k => Math.hypot(X[k[1]] - X[q[1]], Y[k[1]] - Y[q[1]]) > 22)) o.push(q); if (o.length >= most) break; } return o;
  });
  if (cand.some(c => !c.length)) { return null; }
  const steps = []; for (let i = 1; i < lay.walk.length; i++) steps.push([lay.walk[i - 1], lay.walk[i]]);
  const uniq = [...new Map(steps.map(s => [s.join(), s])).values()], at = cand.map(() => 0), touch = T.map((_, i) => uniq.filter(s => s[0] === i || s[1] === i));
  const move = (i, k) => { const d = cand[i][k][2] / (h * .09); return h * .22 * d * d; };
  const ec = (s, max) => { const r = router.go(cand[s[0]][at[s[0]]][1], cand[s[1]][at[s[1]]][1], tol, max, wide); return r ? r.c : 1e7; };
  for (let it = 0; it < 4; it++) {
    let ch = false;
    for (let i = 0; i < N; i++) { const o = at[i]; let bk2 = o, bc = Infinity; for (let k = 0; k < cand[i].length; k++) { at[i] = k; let c = move(i, k); if (c >= bc) continue; for (const s of touch[i]) { c += ec(s, bc - c); if (c >= bc) break; } if (c < bc) { bc = c; bk2 = k; } } at[i] = bk2; if (bk2 !== o) ch = true; }
    if (!ch) break;
  }
  const legs = []; for (const s of steps) { const r = router.go(cand[s[0]][at[s[0]]][1], cand[s[1]][at[s[1]]][1], tol, Infinity, wide); if (!r) { return null; } legs.push(r.e.slice()); }
  // drop dead-end spurs at corners where the shape itself does not turn back
  for (let i = 1; i < legs.length; i++) if (lay.walk[i - 1] !== lay.walk[i + 1]) { const a = legs[i - 1], b = legs[i]; while (a.length > 1 && b.length > 1 && a[a.length - 1] === -b[0]) { a.pop(); b.shift(); } }
  const es = legs.flat();
  return finish(city, lay, p, T, es, km);
}
// Re-route the part of a finished route around arc position s through the junction nearest to (x, y)
function edit(city, r, s, x, y) {
  city.prepare(r.q.mode, r.q.opt || {}); const E = city.E, len = r.edges.map(e => E[Math.abs(e) - 1].len); let v = -1, bd = 1e9;
  for (let j = (y - 300) / 100 | 0; j <= (y + 300) / 100; j++) for (let i = (x - 300) / 100 | 0; i <= (x + 300) / 100; i++) for (const n of city.bk.get(j * city.bw + i) || []) { const d = Math.hypot(city.X[n] - x, city.Y[n] - y); if (d < bd) { bd = d; v = n; } }
  if (v < 0) return null;
  let acc = 0, k = 0; while (k < len.length - 1 && acc + len[k] < s) acc += len[k++];
  const at = r.edges[k], mid = E[Math.abs(at) - 1], p0 = [city.X[mid.a], city.Y[mid.a]], pull = Math.hypot(x - p0[0], y - p0[1]), reach = Math.max(90, Math.min(600, pull * 1.1));
  let i = k, j = k, a = 0, b = 0; while (i > 0 && a < reach) a += len[--i]; while (j < len.length - 1 && b < reach) b += len[++j];
  const st = e => e > 0 ? E[e - 1].a : E[-e - 1].b, en = e => e > 0 ? E[e - 1].b : E[-e - 1].a, A = st(r.edges[i]), B = en(r.edges[j]), R = new Router(city), tol = Math.max(25, pull * .2);
  const u = A === v ? { e: [] } : R.go(A, v, tol), w = v === B ? { e: [] } : R.go(v, B, tol); if (!u || !w) return null;
  const mid2 = u.e.concat(w.e); for (let z = 1; z < mid2.length;) if (mid2[z] === -mid2[z - 1] && en(mid2[z - 1]) !== v) { mid2.splice(z - 1, 2); z = Math.max(1, z - 1); } else z++;
  const es = r.edges.slice(0, i).concat(mid2, r.edges.slice(j + 1)), f = finish(city, r.lay, r.p, r.T, es, r.q.km); return f && pack({ ...f, lay: r.lay, T: r.T, p: r.p }, r.q);
}
const pack = (r, q) => ({ sim: r.sim, wavy: r.wavy, km: r.len / 1000, min: r.len / 1000 / MODES[q.mode].kmh * 60, kinds: r.kinds, h: r.p.h, rot: r.p.r * 180 / Math.PI, edges: r.edges, line: r.pts.map(p => toLL(...p)), target: r.lay.walk.map(i => toLL(...r.T[i])), c: toLL(r.p.x, r.p.y), lay: { edges: r.lay.edges, walk: r.lay.walk, count: r.lay.count, free: r.lay.free }, T: r.T, p: r.p, q: { mode: q.mode, opt: q.opt, km: q.km } });
function finish(city, lay, p, T, es, km) {
  const pts = []; let len = 0; const kinds = new Float64Array(8);
  for (const s of es) { const e = city.E[Math.abs(s) - 1]; len += e.len; kinds[e.c] += e.len; const q = s > 0 ? e.pts : e.pts.slice().reverse(); for (let i = pts.length ? 1 : 0; i < q.length; i++) pts.push(q[i]); }
  if (pts.length < 2) return null;
  // Similarity: share of the shape that is covered, and share of the route that stays on the shape
  const seg = lay.edges.map(([a, b]) => [...T[a], ...T[b]]), rs = []; for (let i = 1; i < pts.length; i++) rs.push([...pts[i - 1], ...pts[i]]);
  const tol = p.h * (lay.free ? .045 : .08), soft = d => d <= tol * .5 ? 1 : d >= tol * 1.5 ? 0 : 1.5 - d / tol, per = Array.from({ length: lay.count }, () => [0, 0]), on = [0, 0];
  lay.edges.forEach(([a, b, o], i) => { const s = seg[i], n = Math.max(3, Math.round(Math.hypot(s[2] - s[0], s[3] - s[1]) / (p.h * .05))); if (o < 0) return; for (let k = 0; k <= n; k++) { per[o][0] += soft(segDist(s[0] + (s[2] - s[0]) * k / n, s[1] + (s[3] - s[1]) * k / n, rs)); per[o][1]++; } });
  for (const s of rs) { const l = Math.hypot(s[2] - s[0], s[3] - s[1]), n = Math.max(1, Math.ceil(l / (p.h * .05))); for (let k = 0; k < n; k++) { const t = (k + .5) / n; on[0] += l / n * soft(segDist(s[0] + (s[2] - s[0]) * t, s[1] + (s[3] - s[1]) * t, seg)); on[1] += l / n; } }
  let ideal = 0; for (let i = 1; i < lay.walk.length; i++) { const a = T[lay.walk[i - 1]], b = T[lay.walk[i]]; ideal += Math.hypot(a[0] - b[0], a[1] - b[1]); }
  const g = per.map(a => a[0] / a[1]), cov = g.reduce((a, b) => a + b, 0) / g.length, acc = on[0] / on[1], sim = 2 * cov * acc / (cov + acc);
  // stair steps: turns beyond those the shape itself has, per letter height of route
  let turns = 0; for (let i = 1; i < rs.length; i++) { const a = rs[i - 1], b = rs[i], la = Math.hypot(a[2] - a[0], a[3] - a[1]), lb = Math.hypot(b[2] - b[0], b[3] - b[1]); if (la && lb) turns += 1 - ((a[2] - a[0]) * (b[2] - b[0]) + (a[3] - a[1]) * (b[3] - b[1])) / la / lb; }
  const wavy = Math.max(0, turns - lay.walk.length) / (len / p.h);
  const read = .6 * sim + .4 * Math.min(...g);
  return { sim: read, wavy, score: read - .07 * wavy - .1 * Math.abs(p.r) - .08 * Math.abs(p.k) - .35 * Math.max(0, len / ideal - 1.08) - .6 * Math.max(0, Math.abs(len / 1000 / km - 1) - .12), len, pts, kinds: [...kinds], edges: es, p, T };
}

const clean = t => t.replace(/i/g, 'İ').replace(/ı/g, 'I').toUpperCase();
function search(city, q, say, early) {
  const words = q.strokes ? [] : clean(q.text).trim().split(/\s+/).map(w => w.replace(/[^A-Z0-9ƏÖÜĞŞÇİ]/g, '').slice(0, 6)).filter(Boolean).slice(0, 2), text = q.strokes ? q.name : words.join(' '); if (!text) return { error: 'empty' };
  city.prepare(q.mode, q.opt || {}); say && say(.05);
  const lays = q.strokes ? [strokes(q.strokes)] : [0, 1].map(s => rows(words, s)); if (lays[1] && JSON.stringify(lays[0].edges) === JSON.stringify(lays[1].edges) && JSON.stringify(lays[0].nodes) === JSON.stringify(lays[1].nodes)) lays.pop();
  const L = Math.min(...lays.map(l => l.L)), h0 = q.km * 1000 / (L * (q.mode === 'bike' ? 1.4 : 1.17));
  const [cx, cy] = toXY(q.at[0], q.at[1]), box = q.only && [cx - q.radius, cy - q.radius, cx + q.radius, cy + q.radius].map(v => v / CELL | 0);
  const all = coarse(city, lays, h0, say, box), W = lays[0].width * h0, inside = c => Math.hypot(c.p.x - cx, c.p.y - cy) <= q.radius;
  const router = new Router(city), pick = (list, n, want, from, to) => {
    const tried = [], res = [];
    for (const c of list) { if (tried.length >= n) break; if (tried.some(t => Math.hypot(t.p.x - c.p.x, t.p.y - c.p.y) < Math.min(500, W * .2))) continue; tried.push(c); }
    tried.forEach((c, i) => { const k = climb(city, lays[c.li], c.p), r = fit(city, router, lays[c.li], k.p, q.km); if (r) res.push({ ...r, li: c.li, lay: lays[c.li] }); say && say(from + (to - from) * .5 * (i + 1) / tried.length); });
    // polish: nudge the leaders and keep every change that reads better
    res.sort((a, b) => b.score - a.score); const lead = [];
    for (const r of res) { if (lead.length >= (q.only ? 3 : want + 4)) break; if (lead.every(o => Math.hypot(o.p.x - r.p.x, o.p.y - r.p.y) > W * .2)) lead.push(r); }
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647 * 2 - 1;
    lead.forEach((b, i) => { const N = q.only ? 24 : q.strokes ? 30 : 64; for (let t = 0; t < N; t++) { const z = t < N * .47 ? 1 : t < N * .75 ? .5 : .25, p = { x: b.p.x + rnd() * b.p.h * .16 * z, y: b.p.y + rnd() * b.p.h * .16 * z, h: b.p.h * (1 + rnd() * .1 * z), r: b.p.r + rnd() * .06 * z, w: Math.max(.8, Math.min(1.35, b.p.w + rnd() * .14 * z)), k: Math.max(-.25, Math.min(.25, b.p.k + rnd() * .1 * z)) }; const n = fit(city, router, lays[b.li], p, q.km); if (n && n.score > b.score) b = { ...n, li: b.li, lay: b.lay }; } lead[i] = b; say && say(from + (to - from) * (.5 + .5 * (i + 1) / lead.length)); });
    res.length = 0; res.push(...lead);
    res.sort((a, b) => b.score - a.score); const out = [];
    for (const r of res) { if (out.length >= want) break; if (out.every(o => Math.hypot(o.p.x - r.p.x, o.p.y - r.p.y) > Math.max(250, W * .22))) out.push(r); }
    return out.sort((a, b) => b.sim - a.sim);
  };
  const here = pick(all.filter(inside), q.tries || (q.strokes ? 30 : 70), q.only ? 1 : 4, .55, .8);
  const tidy = r => pack(r, q);
  if (q.only) return { text, here: here.map(tidy), away: [] };
  if (early && here.length) early({ text, here: here.map(tidy), away: [], partial: true });
  const else_ = pick(all.filter(c => !inside(c) && here.every(o => Math.hypot(o.p.x - c.p.x, o.p.y - c.p.y) > W * .45)), q.tries || (q.strokes ? 30 : 70), 3, .8, 1);
  return { text, here: here.map(tidy), away: else_.map(tidy) };
}
// Distances worth trying for this text: each gives letters of a different, still drawable size
function distances(q) {
  const lay = q.strokes ? strokes(q.strokes) : rows(clean(q.text).trim().split(/\s+/).slice(0, 2), 0), k = lay.L * (q.mode === 'bike' ? 1.4 : 1.17) / 1000, sizes = q.strokes ? [800, 1150, 1600, 2200, 3000] : [330, 430, 560, 720, 920, 1200];
  const out = [], fit = sizes.map(h => Math.round(h * k)); if (Math.max(...fit) < q.km * .8) fit.push(Math.round(q.km * .5), Math.round(q.km * .7), Math.round(q.km * 1.4)); // short text: letters are already huge
  for (const km of fit) { if (km >= 3 && km <= 40 && km >= q.km * .4 && km <= Math.max(q.km * 2.4, q.km + 5) && Math.abs(km - q.km) >= Math.max(1, q.km * .1) && !out.includes(km)) out.push(km); } return out.sort((a, b) => Math.abs(a - q.km) - Math.abs(b - q.km));
}
root.Core = { distances, edit, rows, strokes, setRegion, clean, City, search, layout, MODES, G, toLL, toXY };
})(typeof module !== 'undefined' ? module.exports : self);

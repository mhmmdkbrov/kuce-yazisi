// Ready shapes and helpers that turn a drawing or a picture into strokes.
// A stroke is a list of [x, y] points; y grows upwards, the whole shape is scaled to height 1.
(function (root) {
const arc = (cx, cy, rx, ry, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const t = (a + (b - a) * i / n) * Math.PI / 180; return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)]; });
const star = () => Array.from({ length: 11 }, (_, i) => { const r = i % 2 ? .22 : .52, a = (90 + i * 36) * Math.PI / 180; return [.5 + r * Math.cos(a), .5 + r * Math.sin(a)]; });
const SHAPES = {
  urek: ['Ürək', [[[.5, 0], [.12, .42], [0, .68], [.08, .92], [.27, 1], [.43, .92], [.5, .74], [.57, .92], [.73, 1], [.92, .92], [1, .68], [.88, .42], [.5, 0]]]],
  ulduz: ['Ulduz', [star()]],
  buta: ['Buta', [[[.95, 1], [.62, .97], [.36, .8], [.12, .52], [.05, .26], [.2, .06], [.46, 0], [.7, .1], [.8, .32], [.7, .54], [.56, .7], [.64, .86], [.95, 1]]]],
  nar: ['Nar', [[[.38, .8], [.14, .66], [.04, .4], [.18, .12], [.5, 0], [.82, .12], [.96, .4], [.86, .66], [.62, .8], [.72, 1], [.5, .88], [.28, 1], [.38, .8], [.62, .8]]]],
  alov: ['Alov', [[[.4, 0], [.1, .16], [.04, .42], [.24, .64], [.3, .46], [.46, .74], [.42, 1], [.72, .72], [.84, .4], [.74, .12], [.4, 0]]]],
  pisik: ['Pişik', [[[.2, .12], [.04, .38], [.04, 1], [.3, .74], [.7, .74], [.96, 1], [.96, .38], [.8, .12], [.5, 0], [.2, .12]]]],
  ev: ['Ev', [[[0, .55], [0, 0], [1, 0], [1, .55], [.5, 1], [0, .55], [1, .55]]]],
  baliq: ['Balıq', [[[1.6, .5], [1.25, .85], [.85, .92], [.45, .55], [0, 1], [0, 0], [.45, .45], [.85, .08], [1.25, .15], [1.6, .5]]]],
  tac: ['Tac', [[[0, 0], [0, .9], [.35, .45], [.65, 1], [.95, .45], [1.3, .9], [1.3, 0], [0, 0]]]],
  ildirim: ['İldırım', [[[.55, 1], [0, .42], [.36, .42], [.2, 0], [.8, .58], [.42, .58], [.55, 1]]]],
  sam: ['Şam ağacı', [[[.4, 0], [.4, .2], [0, .2], [.28, .55], [.12, .55], [.5, 1], [.88, .55], [.72, .55], [1, .2], [.6, .2], [.6, 0], [.4, 0]]]],
  ox: ['Ox', [[[0, .5], [1.6, .5], [1.1, 1]], [[1.1, 0], [1.6, .5]]]],
};
// Douglas-Peucker
function thin(p, tol) { if (p.length < 3) return p; const a = p[0], b = p[p.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); let m = 0, k = 0; for (let i = 1; i < p.length - 1; i++) { const e = L > 1e-6 ? Math.abs(dx * (p[i][1] - a[1]) - dy * (p[i][0] - a[0])) / L : Math.hypot(p[i][0] - a[0], p[i][1] - a[1]); if (e > m) { m = e; k = i; } } return m < tol ? [a, b] : thin(p.slice(0, k + 1), tol).slice(0, -1).concat(thin(p.slice(k), tol)); }
// Scale to height 1 (or width 2.4 at most), drop detail that streets cannot draw
function tidy(strokes, max = 26) {
  strokes = strokes.filter(s => s.length > 1); if (!strokes.length) return null;
  const all = strokes.flat(), x0 = Math.min(...all.map(p => p[0])), x1 = Math.max(...all.map(p => p[0])), y0 = Math.min(...all.map(p => p[1])), y1 = Math.max(...all.map(p => p[1])), k = Math.max(y1 - y0, (x1 - x0) / 2.4); if (k < 1e-6) return null;
  const n = strokes.map(s => s.map(p => [(p[0] - x0) / k, (p[1] - y0) / k])); let out = n, t = .015;
  do { out = n.map(s => thin(s, t)).filter(s => s.some(p => Math.hypot(p[0] - s[0][0], p[1] - s[0][1]) > .06)); t *= 1.25; } while (out.reduce((a, s) => a + s.length, 0) > max && t < .3);
  return out.length ? out : null;
}
// Outline of the main figure in a picture. data: RGBA pixels
function outline(data, w, h) {
  const g = new Uint8Array(w * h), hist = new Float64Array(256); let clear = 0;
  for (let i = 0; i < w * h; i++) { if (data[i * 4 + 3] < 128) clear++; }
  const alpha = clear > w * h * .04;
  for (let i = 0; i < w * h; i++) { g[i] = alpha ? (data[i * 4 + 3] < 128 ? 255 : 0) : .3 * data[i * 4] + .59 * data[i * 4 + 1] + .11 * data[i * 4 + 2]; hist[g[i]]++; }
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i]; let wb = 0, sb = 0, best = -1, cut = 128;
  for (let i = 0; i < 256; i++) { wb += hist[i]; if (!wb || wb === w * h) continue; sb += i * hist[i]; const d = sb / wb - (sum - sb) / (w * h - wb), v = wb * (w * h - wb) * d * d; if (v > best) { best = v; cut = i; } }
  // the figure is whatever differs from the border
  let dark = 0, n = 0; for (let x = 0; x < w; x++) for (const y of [0, h - 1]) { dark += g[y * w + x] <= cut; n++; } for (let y = 0; y < h; y++) for (const x of [0, w - 1]) { dark += g[y * w + x] <= cut; n++; }
  const figDark = dark < n / 2, on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && (g[y * w + x] <= cut) === figDark;
  const seen = new Uint8Array(w * h); let top = null;
  for (let i = 0; i < w * h; i++) { if (seen[i] || !on(i % w, i / w | 0)) continue; let c = 0; const q = [i]; seen[i] = 1; while (q.length) { const j = q.pop(), x = j % w, y = j / w | 0; c++; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b; if (on(X, Y) && !seen[Y * w + X]) { seen[Y * w + X] = 1; q.push(Y * w + X); } } } if (!top || c > top.c) top = { c, i }; }
  if (!top || top.c < 40) return null;
  // Moore boundary walk from the first pixel of the largest figure
  const D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], sx = top.i % w, sy = top.i / w | 0, out = []; let x = sx, y = sy, d = 6;
  for (let s = 0; s < 8 * (w + h) * 4; s++) { out.push([x, h - y]); let f = false; for (let k = 0; k < 8; k++) { const e = (d + 6 + k) % 8; if (on(x + D[e][0], y + D[e][1])) { x += D[e][0]; y += D[e][1]; d = e; f = true; break; } } if (!f || (x === sx && y === sy)) break; }
  out.push(out[0]); return out;
}
root.Shapes = { SHAPES, tidy, outline, thin };
})(typeof module !== 'undefined' ? module.exports : self);

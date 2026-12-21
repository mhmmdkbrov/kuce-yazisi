// Live guidance along a finished route. Pure logic, no DOM: feed it positions in metres.
(function (root) {
const OFF = 35, BACK = 25;
class Live {
  constructor(xy) {
    this.xy = xy; this.d = [0]; for (let i = 1; i < xy.length; i++) this.d.push(this.d[i - 1] + Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]));
    this.len = this.d[this.d.length - 1]; this.s = 0; this.on = false; this.done = false; this.away = 0; this.off = false; this.turns = this.findTurns();
  }
  at(s) { s = Math.max(0, Math.min(this.len, s)); let i = 1; while (i < this.d.length - 1 && this.d[i] < s) i++; const l = this.d[i] - this.d[i - 1] || 1, t = (s - this.d[i - 1]) / l, a = this.xy[i - 1], b = this.xy[i]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  // A turn is a change of heading measured 14 m before and after a corner, so small kinks stay silent
  findTurns() {
    const out = [];
    for (let i = 1; i < this.xy.length - 1; i++) {
      const s = this.d[i], p = this.xy[i], a = this.at(s - 14), b = this.at(s + 14), h1 = Math.atan2(p[1] - a[1], p[0] - a[0]), h2 = Math.atan2(b[1] - p[1], b[0] - p[0]);
      let g = (h2 - h1) * 180 / Math.PI; g = ((g + 540) % 360) - 180; const m = Math.abs(g); if (m < 38) continue;
      const t = { s, g, kind: m > 150 ? 'back' : g > 0 ? 'left' : 'right' }, last = out[out.length - 1];
      if (last && s - last.s < 18) { if (m > Math.abs(last.g)) out[out.length - 1] = t; } else out.push(t);
    }
    return out;
  }
  // Among equally close spots prefer the one just ahead, since a street may be used out and back
  near(x, y, lo, hi) { let best = { d: Infinity, s: 0, c: Infinity }; for (let i = 1; i < this.xy.length; i++) { if (this.d[i] < lo || this.d[i - 1] > hi) continue; const a = this.xy[i - 1], b = this.xy[i], dx = b[0] - a[0], dy = b[1] - a[1], q = dx * dx + dy * dy, l = this.d[i] - this.d[i - 1] || 1, t0 = Math.max(0, (lo - this.d[i - 1]) / l), t1 = Math.min(1, (hi - this.d[i - 1]) / l), t = q ? Math.max(t0, Math.min(t1, ((x - a[0]) * dx + (y - a[1]) * dy) / q)) : 0, s = this.d[i - 1] + l * t, d = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); const c = d + (s < this.s ? .5 : .2) * Math.abs(s - this.s); if (c < best.c) best = { d, s, c }; } return best; }
  update(x, y, acc = 10) {
    const slack = OFF + Math.min(25, Math.max(0, acc - 15)), start = this.xy[0];
    if (!this.on) { const d = Math.hypot(x - start[0], y - start[1]); if (d > 30) return { state: 'go', d, dir: Math.atan2(start[1] - y, start[0] - x) }; this.on = true; }
    if (this.done) return { state: 'done' };
    // look only a little ahead: the route may use the same street twice
    let m = this.near(x, y, this.s - 30, this.s + 120), alert = false;
    if (m.d > slack) {
      this.away++;
      const ahead = this.near(x, y, this.s, this.len); if (this.away > 3 && ahead.d < BACK) { m = ahead; this.away = 0; }
      else if (this.away >= 2) { alert = !this.off; this.off = true; return { state: 'off', d: m.d, alert, s: this.s, dir: (([a, b]) => Math.atan2(b - y, a - x))(this.at(m.s)) }; }
      else return this.info(false);
    } else this.away = 0;
    const back = this.off; this.off = false; this.s = Math.max(this.s, m.s);
    if (this.s > this.len - 20) { this.done = true; return { state: 'done' }; }
    return this.info(back);
  }
  info(back) { const t = this.turns.find(t => t.s > this.s + 4); return { state: 'on', s: this.s, left: this.len - this.s, turn: t && { kind: t.kind, in: t.s - this.s, id: t.s }, back }; }
}
root.Live = Live;
})(typeof module !== 'undefined' ? module.exports : self);

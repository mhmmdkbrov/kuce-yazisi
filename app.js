{
const $ = i => document.getElementById(i), cv = $('map'), ctx = cv.getContext('2d'), base = document.createElement('canvas'), bx = base.getContext('2d');
const COL = ['--a', '--b', '--c', '--d', '--e', '--f', '--g', '--h'].map(v => getComputedStyle(document.documentElement).getPropertyValue(v).trim());
const { toXY } = Core, m5 = (a, b) => toXY((a + 4976000) / 1e5, (b + 4029000) / 1e5);
const KIND = [['Prospekt', '#ff5f1f', [1]], ['Küçə', '#ffd23f', [2, 3]], ['Həyət və xidmət yolu', '#22d3a6', [4, 5]], ['Piyada yolu', '#6fc3ff', [6]], ['Pilləkən', '#ff8fb1', [7]]];
let W = 0, H = 0, dpr = 1, view = { x: 7500, y: -10000, s: .06 }, drawn = null, layers = null, metro = [], routes = [], sel = 0, at = [49.86, 40.385], worker, job = 0, busy = false, me = null, live = null, region = null, regions = [], load = 0, drag = null, onmsg = null, pad = [], shared = null;
const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), toast = t => { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').hidden = true, 3500); };

/* ---------- map ---------- */
const mode = () => document.querySelector('[name=m]:checked').value;
const P = (x, y) => [(x - view.x) * view.s + W / 2, (-y - view.y) * view.s + H / 2];
const rot = d => ['şərqə', 'şimal-şərqə', 'şimala', 'şimal-qərbə', 'qərbə', 'cənub-qərbə', 'cənuba', 'cənub-şərqə'][(Math.round(d / (Math.PI / 4)) + 8) % 8], dist = m => m < 950 ? Math.max(10, Math.round(m / 10) * 10) + ' m' : (m / 1000).toFixed(1) + ' km';
const inv = (px, py) => [(px - W / 2) / view.s + view.x, -((py - H / 2) / view.s + view.y)];
function room() { const wide = innerWidth > 860; return wide ? { l: 400, r: 70, t: 60, b: $('info').hidden ? 30 : $('info').offsetHeight + 40 } : { l: 48, r: 70, t: 34, b: 24 }; }
function size() { const wide = innerWidth > 860, box = wide ? document.body : $('side'); if ($('info').parentNode !== box) box.insertBefore($('info'), wide ? null : $('adv')); const r = cv.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; for (const c of [cv, base]) { c.width = W * dpr; c.height = H * dpr; } drawn = null; paint(); }
function drawBase() {
  bx.setTransform(1, 0, 0, 1, 0, 0); bx.fillStyle = '#121517'; bx.fillRect(0, 0, base.width, base.height); if (!layers) return;
  const k = view.s * dpr; bx.setTransform(k, 0, 0, k, (W / 2 - view.x * view.s) * dpr, (H / 2 - view.y * view.s) * dpr);
  bx.fillStyle = '#1b1f22'; bx.fill(layers.land);
  bx.fillStyle = '#0a1826'; bx.fill(layers.w); bx.fillStyle = '#1b1f22'; bx.fill(layers.l); bx.fillStyle = '#1c2c22'; bx.fill(layers.g);
  bx.lineCap = 'round'; bx.lineJoin = 'round'; const s = view.s, px = v => v / s;
  const st = (c, col, w) => { bx.strokeStyle = col; bx.lineWidth = Math.max(px(w), 0); bx.stroke(layers[c]); };
  if (s > .13) { st(5, '#2b3135', s > .4 ? 1.6 : .7); st(6, '#2e3833', s > .4 ? 1.3 : .6); st(7, '#4a4146', 1.2); }
  if (s > .075) st(4, '#333a3f', s > .3 ? 2.2 : .8);
  st(3, '#3d454b', s > .3 ? 3 : s > .1 ? 1.2 : .6); st(2, '#4e585f', s > .3 ? 4.5 : s > .1 ? 2 : 1); st(1, '#66717a', s > .3 ? 5.5 : s > .1 ? 2.6 : 1.4); st(0, '#84694c', s > .3 ? 6 : 1.8);
  drawn = { ...view };
}
let raf = 0, idle = 0;
const paint = () => { if (!raf) raf = requestAnimationFrame(frame); };
function trace(line, f) { ctx.beginPath(); line.forEach((p, i) => { const q = P(...p); i ? ctx.lineTo(...q) : ctx.moveTo(...q); }); if (f !== 0) ctx.stroke(); }
function label(t, x, y, font, col) { ctx.font = font; ctx.textAlign = 'center'; ctx.lineWidth = 3.5; ctx.strokeStyle = '#0d0f11'; ctx.strokeText(t, x, y); ctx.fillStyle = col; ctx.fillText(t, x, y); }
function frame() {
  raf = 0; if (!drawn) drawBase();
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#121517'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (drawn) { const k = view.s / drawn.s, ox = (W / 2 + (drawn.x - view.x) * view.s - W / 2 * k) * dpr, oy = (H / 2 + (drawn.y - view.y) * view.s - H / 2 * k) * dpr; ctx.setTransform(k, 0, 0, k, ox, oy); ctx.drawImage(base, 0, 0);
    if (drawn.x !== view.x || drawn.y !== view.y || drawn.s !== view.s) { clearTimeout(idle); idle = setTimeout(() => { drawn = null; paint(); }, 110); } }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.lineCap = ctx.lineJoin = 'round';
  // search area
  if (!live) { const c = P(...toXY(...at)), R = $('rad').value * 1000 * view.s; ctx.beginPath(); ctx.arc(...c, R, 0, 7); ctx.fillStyle = '#ffffff09'; ctx.fill(); ctx.setLineDash([5, 6]); ctx.lineWidth = 1.5; ctx.strokeStyle = '#ffffff99'; ctx.stroke(); ctx.setLineDash([]); }
  const F = '"Fira Sans Condensed","Arial Narrow",sans-serif';
  if (view.s > .045) { const put = []; for (const [n, x, y] of metro) { const q = P(x, y); if (q[0] < -40 || q[1] < -20 || q[0] > W + 40 || q[1] > H + 20 || put.some(o => Math.abs(o[0] - q[0]) < 92 && Math.abs(o[1] - q[1]) < 18)) continue; put.push(q); ctx.beginPath(); ctx.arc(...q, 2.5, 0, 7); ctx.fillStyle = '#abb4ba'; ctx.fill(); label(n, q[0], q[1] - 7, '500 13px ' + F, '#c3cbd0'); } }
  const order = routes.map((_, i) => i).filter(i => i !== sel && !live); if (routes[sel]) order.push(sel);
  for (const i of order) {
    const r = routes[i], on = i === sel, col = COL[i];
    ctx.strokeStyle = '#0b0d0e'; ctx.lineWidth = on ? 9 : 5; ctx.globalAlpha = on ? .9 : .5; trace(r.xy); ctx.globalAlpha = on ? 1 : .75; ctx.strokeStyle = col; ctx.lineWidth = on ? 5 : 2.5; trace(r.xy); ctx.globalAlpha = 1;
    if (!on) { const q = P(...toXY(...r.c)); badge(q, r.name, col); }
  }
  const r = routes[sel];
  if (r) {
    if ($('tg').checked) { ctx.setLineDash([3, 6]); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; trace(r.txy); ctx.setLineDash([]); }
    // direction arrows and kilometre marks
    for (const pass of [0, 1]) {
    let d = 0, nextA = 160 / view.s, km = 1; const step = r.km > 24 ? 5 : r.km > 12 ? 2 : 1; km = step;
    for (let i = 1; i < r.xy.length; i++) { const a = r.xy[i - 1], b = r.xy[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      while (!pass && d + l >= nextA) { const t = (nextA - d) / l, q = P(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), g = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); ctx.save(); ctx.translate(...q); ctx.rotate(g); ctx.beginPath(); ctx.moveTo(-3, -4); ctx.lineTo(3, 0); ctx.lineTo(-3, 4); ctx.strokeStyle = '#0d0f11'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore(); nextA += 90 / view.s; }
      while (pass && d + l >= km * 1000) { const t = (km * 1000 - d) / l, q = P(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); ctx.beginPath(); ctx.arc(...q, 10, 0, 7); ctx.fillStyle = '#0d0f11'; ctx.fill(); ctx.strokeStyle = COL[sel]; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.font = '600 13px ' + F; ctx.textAlign = 'center'; ctx.fillText(km, q[0], q[1] + 4.5); km += step; }
      d += l; }
    }
    if (live) { ctx.strokeStyle = '#ffffffcc'; ctx.lineWidth = 3; if (live.trail.length > 1) trace(live.trail); }
    badge(P(...r.xy[r.xy.length - 1]), 'SON', '#ffffff'); badge(P(...r.xy[0]), 'START ›', COL[0] === COL[sel] ? '#ffffff' : COL[sel]);
  }
  if (drag) { const a = P(...drag.from), b = P(...drag.to); ctx.setLineDash([6, 6]); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.arc(...b, 11, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); }
  if (me) { const q = P(...me.xy); ctx.beginPath(); ctx.arc(...q, Math.max(12, Math.min(200, (me.acc || 0) * view.s)), 0, 7); ctx.fillStyle = '#4da3ff33'; ctx.fill(); ctx.beginPath(); ctx.arc(...q, 8, 0, 7); ctx.fillStyle = '#4da3ff'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke(); }
}
function badge(q, t, col) { ctx.font = 'italic 800 18px "Fira Sans Extra Condensed","Arial Narrow",sans-serif'; const w = Math.max(24, ctx.measureText(t).width + 14); ctx.beginPath(); const X = q[0] - w / 2, Y = q[1] - 13; ctx.moveTo(X + 4, Y); ctx.lineTo(X + w + 2, Y); ctx.lineTo(X + w - 2, Y + 26); ctx.lineTo(X, Y + 26); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = '#0d0f11'; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#0d0f11'; ctx.textAlign = 'center'; ctx.fillText(t, q[0], q[1] + 6); }
function zoom(f, px = W / 2, py = H / 2) { const s = Math.max(.02, Math.min(1.6, view.s * f)), k = 1 / view.s - 1 / s; view.x += (px - W / 2) * k; view.y += (py - H / 2) * k; view.s = s; paint(); }
function frameOn(xy) { const p = room(); let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of xy) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, -y); d = Math.max(d, -y); } const s = Math.min((W - p.l - p.r) / (c - a), (H - p.t - p.b) / (d - b), 1) * .92; view.s = s; view.x = (a + c) / 2 - ((p.l - p.r) / 2) / s; view.y = (b + d) / 2 - ((p.t - p.b) / 2) / s; paint(); }

const ptr = new Map(); let moved = 0;
function grab(px, py) { const r = routes[sel]; if (live || busy || !worker || !$('ed').checked || !r?.edges) return null; const [x, y] = inv(px, py), g = new Live(r.xy), n = g.near(x, y, 0, g.len); if (n.d * view.s > 24) return null; return { s: n.s, from: g.at(n.s), to: [x, y] }; }
cv.addEventListener('pointerdown', e => { try { cv.setPointerCapture(e.pointerId); } catch {} ptr.set(e.pointerId, [e.offsetX, e.offsetY]); if (ptr.size === 1) { moved = 0; drag = grab(e.offsetX, e.offsetY); } else drag = null; });
cv.addEventListener('pointermove', e => {
  const o = ptr.get(e.pointerId); if (!o) return; const n = [e.offsetX, e.offsetY];
  if (drag) { moved += Math.hypot(n[0] - o[0], n[1] - o[1]); drag.to = inv(...n); ptr.set(e.pointerId, n); paint(); return; }
  if (ptr.size === 1) { moved += Math.hypot(n[0] - o[0], n[1] - o[1]); if (moved > 5) { if (live) live.follow = false; view.x -= (n[0] - o[0]) / view.s; view.y -= (n[1] - o[1]) / view.s; paint(); } }
  else { moved = 99; const q = [...ptr.entries()].find(([k]) => k !== e.pointerId)[1], d0 = Math.hypot(o[0] - q[0], o[1] - q[1]), d1 = Math.hypot(n[0] - q[0], n[1] - q[1]); view.x -= (n[0] - o[0]) / 2 / view.s; view.y -= (n[1] - o[1]) / 2 / view.s; if (d0 > 5) zoom(d1 / d0, (n[0] + q[0]) / 2, (n[1] + q[1]) / 2); }
  ptr.set(e.pointerId, n);
});
cv.addEventListener('pointerup', e => { const solo = ptr.size === 1; ptr.delete(e.pointerId); if (drag) { const d = drag; drag = null; paint(); if (moved > 12) { reroute(d); return; } } if (solo && moved <= 12) tap(e.offsetX, e.offsetY); });
cv.addEventListener('pointercancel', e => { ptr.delete(e.pointerId); drag = null; paint(); });
cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016)), e.offsetX, e.offsetY); }, { passive: false });
function tap(px, py) {
  if (live) return;
  if (routes[sel]) { const q = P(...routes[sel].xy[0]); if (Math.abs(px - q[0]) < 38 && Math.abs(py - q[1]) < 22) return guide(); }
  let hit = -1, bd = 12; routes.forEach((r, i) => { for (let k = 1; k < r.xy.length; k++) { const a = P(...r.xy[k - 1]), b = P(...r.xy[k]), dx = b[0] - a[0], dy = b[1] - a[1], q = dx * dx + dy * dy, t = q ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / q)) : 0, d = Math.hypot(px - a[0] - dx * t, py - a[1] - dy * t); if (d < bd) { bd = d; hit = i; } } });
  if (hit >= 0 && hit !== sel) return pick(hit, false); if (hit === sel && hit >= 0) return;
  at = Core.toLL(...inv(px, py)); stale(); paint();
}
$('zi').onclick = () => zoom(1.5); $('zo').onclick = () => zoom(1 / 1.5); $('zf').onclick = () => { if (live) { live.follow = true; follow(); } else if (routes[sel]) frameOn(routes[sel].xy); };
addEventListener('keydown', e => { if (/INPUT/.test(e.target.tagName) || live) return; const d = { ArrowLeft: [-60, 0], ArrowRight: [60, 0], ArrowUp: [0, -60], ArrowDown: [0, 60] }[e.key]; if (d) { view.x += d[0] / view.s; view.y += d[1] / view.s; paint(); } else if (e.key === '+' || e.key === '=') zoom(1.4); else if (e.key === '-') zoom(1 / 1.4); });

/* ---------- results ---------- */
const time = m => m < 60 ? Math.round(m) + ' dəq' : Math.floor(m / 60) + ' s ' + String(Math.round(m % 60)).padStart(2, '0') + ' dəq';
function where(c) { const [x, y] = toXY(...c); let b = null; for (const s of metro) { const d = Math.hypot(s[1] - x, s[2] - y); if (!b || d < b.d) b = { d, s }; } if (!b) return region.name; if (b.s[3] === 'p' && b.d > 2000) b = { s: [region.name + ' mərkəzi', ...toXY(...region.center), 'c'], d: 0 }, b.d = Math.hypot(b.s[1] - x, b.s[2] - y); const M = b.s[3] === 'c' ? ['', 'ndən'] : b.s[3] === 'p' ? ['', ''] : [' metrosu', ' metrosundan']; if (b.d < 650) return b.s[0] + M[0] + ' yanı'; const dir = ['şərq', 'şimal-şərq', 'şimal', 'şimal-qərb', 'qərb', 'cənub-qərb', 'cənub', 'cənub-şərq'][(Math.round(Math.atan2(y - b.s[2], x - b.s[1]) / (Math.PI / 4)) + 8) % 8]; return M[1] ? b.s[0] + M[1] + ' ' + (b.d / 1000).toFixed(1) + ' km ' + dir : b.s[0] + ', ' + (b.d / 1000).toFixed(1) + ' km ' + dir; }
function thumb(r, col) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of r.xy) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, -y); d = Math.max(d, -y); } const s = Math.min(56 / (c - a), 36 / (d - b)); return `<svg viewBox="0 0 62 42" aria-hidden="true"><path fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round" d="M${r.xy.map(p => (31 + (p[0] - (a + c) / 2) * s).toFixed(1) + ' ' + (21 + (-p[1] - (b + d) / 2) * s).toFixed(1)).join('L')}"/></svg>`; }
const dress = (r, i) => ({ ...r, name: 'ABCDEFGH'[i], xy: r.line.map(p => toXY(...p)), txy: (r.target || []).map(p => toXY(...p)), where: where(r.c) });
const far = r => me ? '<br>starta ' + dist(Math.hypot(r.xy[0][0] - me.xy[0], r.xy[0][1] - me.xy[1])) : '';
let last = null;
function show(res, q, keep) {
  last = [res, q];
  $('ed').checked = false;
  routes = [...res.here.map(r => ({ ...r, g: 0 })), ...res.away.map(r => ({ ...r, g: 1 })), ...(res.extra || []).map(r => ({ ...r, g: 2 }))].map((r, i) => dress({ ...r, mode: q.mode, text: res.text }, i));
  const row = (r, i) => `<button class="r" data-i="${i}" style="--k:${COL[i]}"><em>${r.name}</em>${thumb(r, COL[i])}<span><strong></strong><small>${r.km.toFixed(1)} km · ${time(r.min)}${far(r)}</small></span><b>${Math.round(r.sim * 100)}%</b></button>`;
  const sec = (t, g, none) => `<h2>${t}</h2>` + (routes.some(r => r.g === g) ? routes.map((r, i) => r.g === g ? row(r, i) : '').join('') : `<p class="none">${none}</p>`);
  $('list').innerHTML = res.shared ? sec('Sənə göndərilən marşrut', 0, '') : (res.extra ? sec('Tövsiyə olunan məsafə', 2, '') : '') + sec('Seçdiyin ərazidə', 0, 'Bu ərazidə uyğun yer tapılmadı. Məsafəni azalt və ya radiusu böyüt.') + sec('Digər ərazilərdə', 1, res.partial ? 'Axtarılır…' : 'Başqa uyğun yer tapılmadı.');
  document.querySelectorAll('.r').forEach(b => { b.querySelector('strong').textContent = routes[b.dataset.i].where; b.onclick = () => pick(+b.dataset.i, true); });
  if (!res.extra) hush();
  if (routes.length) pick(keep && sel < routes.length ? sel : 0, !keep); else { $('info').hidden = true; paint(); }
}
function pick(i, move) {
  sel = i; const r = routes[i]; document.querySelectorAll('.r').forEach(b => b.setAttribute('aria-pressed', +b.dataset.i === i));
  $('info').hidden = false; $('i-s').textContent = Math.round(r.sim * 100) + '%'; $('i-k').textContent = r.km.toFixed(1) + ' km'; $('i-t').textContent = time(r.min); $('i-tl').textContent = Core.MODES[r.mode].kmh + ' km/saatla';
  $('edl').hidden = !r.edges; $('undo').hidden = !r.old; $('mix').hidden = !r.kinds; $('tg').parentNode.hidden = !r.txy.length; $('run').textContent = { walk: 'Gəzintiyə başla', run: 'Qaçışa başla', bike: 'Sürməyə başla' }[r.mode];
  const parts = !r.kinds ? [] : KIND.map(([n, c, k]) => [n, c, k.reduce((a, j) => a + r.kinds[j], 0) / r.km / 10]).filter(p => p[2] >= .5);
  $('mix').innerHTML = '<i>' + parts.map(p => `<u style="width:${p[2]}%;background:${p[1]}"></u>`).join('') + '</i>' + parts.map(p => `<span style="--q:${p[1]}">${p[0]} ${Math.round(p[2])}%</span>`).join(' ');
  if (move) frameOn(r.xy); paint();
}
$('tg').onchange = paint;
$('ed').onchange = () => { if ($('ed').checked) toast('Seçilmiş xətti tutub istədiyin küçəyə dart'); };
function swap(r) { routes[sel] = r; const b = document.querySelector(`.r[data-i="${sel}"]`); if (b) { b.querySelector('b').textContent = Math.round(r.sim * 100) + '%'; b.querySelector('small').innerHTML = `${r.km.toFixed(1)} km · ${time(r.min)}${far(r)}`; b.querySelector('svg').outerHTML = thumb(r, COL[sel]); } pick(sel, false); }
function reroute(d) { const o = routes[sel], i = sel; busy = true; toast('Yol dəyişdirilir…'); onmsg = m => { busy = false; if (!m.edited || i !== sel) { toast('Bu küçədən keçmək olmur. Başqa yerə dart.'); return; } swap({ ...dress({ ...m.edited, mode: o.mode, text: o.text, g: o.g }, i), old: o }); toast('Marşrut dəyişdi: ' + m.edited.km.toFixed(1) + ' km'); }; const { edges, lay, T, p, q } = o; worker.postMessage({ id: ++job, edit: { r: { edges, lay, T, p, q }, s: d.s, x: d.to[0], y: d.to[1] } }); }
$('undo').onclick = () => { const r = routes[sel]; if (r?.old) swap(r.old); };

/* ---------- form ---------- */
const RULES = { walk: 'Magistral və tunel çıxarılıb.', run: 'Magistral, tunel və pilləkən çıxarılıb.', bike: 'Magistral, tunel, pilləkən və piyada yolu çıxarılıb. Birtərəfli küçələrdə yalnız icazəli istiqamət.' };
const kind = () => document.querySelector('[name=k]:checked').value;
$('p-shape').innerHTML = Object.entries(Shapes.SHAPES).map(([id, [n, st]], i) => { const t = Shapes.tidy(st, 40), w = Math.max(...t.flat().map(p => p[0])), k = Math.min(36 / w, 32); return `<label><input type="radio" name="s" id="s-${id}" value="${id}"${i ? '' : ' checked'}><svg viewBox="0 0 40 36" aria-hidden="true">${t.map(l => `<path d="M${l.map(p => (20 + (p[0] - w / 2) * k).toFixed(1) + ' ' + (34 - p[1] * k).toFixed(1)).join('L')}"/>`).join('')}</svg>${n}</label>`; }).join('');
const pc = $('pad'), px = pc.getContext('2d');
function drawPad() { const r = pc.getBoundingClientRect(); if (!r.width) return; pc.width = r.width * dpr; pc.height = r.height * dpr; px.setTransform(dpr, 0, 0, dpr, 0, 0); px.lineCap = px.lineJoin = 'round'; px.lineWidth = 4; px.strokeStyle = COL[0]; for (const s of pad) { px.beginPath(); s.forEach((p, i) => i ? px.lineTo(p[0], r.height - p[1]) : px.moveTo(p[0], r.height - p[1])); px.stroke(); } }
let pen = false; const at2 = e => [e.offsetX, pc.clientHeight - e.offsetY];
pc.addEventListener('pointerdown', e => { try { pc.setPointerCapture(e.pointerId); } catch {} pen = true; pad.push([at2(e)]); });
pc.addEventListener('pointermove', e => { if (!pen) return; const s = pad[pad.length - 1], p = at2(e), l = s[s.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 3) { s.push(p); drawPad(); } });
for (const t of ['pointerup', 'pointercancel']) pc.addEventListener(t, () => { pen = false; pad = pad.filter(s => s.length > 1); stale(); });
$('d-undo').onclick = () => { pad.pop(); drawPad(); }; $('d-clear').onclick = () => { pad = []; drawPad(); };
$('d-file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const b = await createImageBitmap(f), k = Math.min(1, 260 / Math.max(b.width, b.height)), w = Math.max(8, Math.round(b.width * k)), h = Math.max(8, Math.round(b.height * k)), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(b, 0, 0, w, h); const o = Shapes.outline(g.getImageData(0, 0, w, h).data, w, h); if (!o) throw 0; const t = Shapes.tidy([o])[0], W = Math.max(...t.map(p => p[0])), z = Math.min((pc.clientWidth - 24) / W, pc.clientHeight - 24); pad = [t.map(p => [(pc.clientWidth - W * z) / 2 + p[0] * z, 12 + p[1] * z])]; drawPad(); $('d-note').textContent = 'Şəklin konturu götürüldü. Bəyənmirsənsə, təmizlə və əllə çək.'; stale(); } catch { $('d-note').textContent = 'Kontur tapılmadı. Ağ fonda sadə, tünd fiqur yoxla.'; } };
function sync() { const k = kind(); for (const n of ['text', 'shape', 'draw']) $('p-' + n).hidden = k !== n; if (k === 'draw') drawPad(); $('kmo').textContent = $('km').value + ' km'; $('rado').textContent = String($('rad').value).replace('.', ',') + ' km'; $('rules').textContent = RULES[mode()]; $('stl').hidden = mode() !== 'walk'; }
function stale() { if (routes.length && !busy) $('msg').textContent = 'Parametrlər dəyişib. Yenidən axtar.'; }
$('side').addEventListener('input', e => { if (e.target.name === 'k' && e.target.value !== 'text' && +$('km').value < 9) $('km').value = 9; if (e.target.name === 'c' || e.target.closest('#info')) return; sync(); stale(); paint(); });
$('text').addEventListener('keydown', e => { if (e.key === 'Enter') find(); });
const query = () => { const q = { text: $('text').value, mode: mode(), km: +$('km').value, radius: $('rad').value * 1000, at, opt: { noPrimary: $('np').checked, noService: $('ns').checked, steps: mode() === 'walk' && !$('st').checked } }, k = kind(); if (k === 'shape') { const [n, st] = Shapes.SHAPES[document.querySelector('[name=s]:checked').value]; q.name = n; q.strokes = Shapes.tidy(st); } else if (k === 'draw') { q.name = 'Rəsm'; q.strokes = Shapes.tidy(pad); } return q; };
function find() {
  if (busy || !worker) return; const q = query(), say = t => { $('msg').textContent = t; };
  if (kind() === 'text') {
    const w = Core.clean(q.text).trim().split(/\s+/).filter(Boolean), bad = [...new Set(w.join('').replace(/[A-Z0-9ƏÖÜĞŞÇİ]/g, ''))];
    if (bad.length) return say('Bu işarələr hələ yoxdur: ' + bad.join(' ') + '. Rəqəm və Azərbaycan hərfləri yaz.');
    if (!w.length) { $('text').focus(); return say('Əvvəl rəqəm və ya söz yaz.'); }
    if (w.length > 2) return say('Ən çox iki sətir olur.'); if (w.some(x => x.length > 6)) return say('Hər sətirdə ən çox 6 simvol olur.');
    if (w.length === 2 && q.km < 10) say('İki sətir üçün 12 km və daha çox daha oxunaqlı alınır.'); else say('');
  } else if (!q.strokes) return say('Əvvəl sahədə nəsə çək və ya şəkil yüklə.'); else say('');
  hush(); shared = null;
  busy = true; let part = false; $('go').disabled = true; $('go').querySelector('span').textContent = 'Küçələr yoxlanılır… 0%'; worker.postMessage({ q, id: ++job });
  onmsg = d => {
    if (d.p != null) { $('go').querySelector('i').style.width = d.p * 100 + '%'; $('go').querySelector('span').textContent = 'Küçələr yoxlanılır… ' + Math.round(d.p * 100) + '%'; return; }
    if (d.part) { show(d.part, q); part = true; return; }
    busy = false; $('go').disabled = false; $('go').querySelector('i').style.width = 0; $('go').querySelector('span').textContent = 'Marşrut tap';
    if (d.err || !d.r || d.r.error) { $('msg').textContent = 'Axtarış alınmadı. Yenidən yoxla.'; console.error(d.err); return; } show(d.r, q, part); advise(q, d.r.here[0]); if (!part && innerWidth <= 860 && routes.length) $('info').scrollIntoView({ block: 'start' });
  };
}
$('go').onclick = find;

/* ---------- distance advice ---------- */
// The same text is really routed at a few other distances in the chosen area, one at a time in the background
let adv = null, advId = 0;
function hush() { adv = null; $('adv').hidden = true; }
function advise(q, mine) {
  const todo = Core.distances(q); if (!todo.length) return; adv = { id: ++advId, q, todo, mine, got: mine ? [{ ...mine, me: true }] : [], all: todo.length, on: null };
  $('adv').querySelector('h2').textContent = { walk: 'Neçə km gəzsən daha yaxşı alınar?', run: 'Neçə km qaçsan daha yaxşı alınar?', bike: 'Neçə km sürsən daha yaxşı alınar?' }[q.mode]; $('adv').hidden = false; drawAdvice(); nextAdvice();
}
function nextAdvice() { if (adv?.todo.length && !live) worker.postMessage({ adv: adv.id, q: { ...adv.q, km: adv.todo.shift() } }); }
function advised(d) {
  if (!adv || d.adv !== adv.id) return; adv.left = adv.todo.length; const b = d.best;
  // keep one bar per real distance, the better one
  if (b) { const same = adv.got.findIndex(g => !g.me && Math.abs(g.km - b.km) < .5); if (same < 0) adv.got.push(b); else if (b.sim > adv.got[same].sim) adv.got[same] = b; }
  adv.done = !adv.todo.length; drawAdvice(); nextAdvice();
}
function drawAdvice() {
  const g = adv.got.slice().sort((a, b) => a.km - b.km), pc = r => Math.round(r.sim * 100), mine = adv.mine, worth = r => r.sim - (mine ? .06 * Math.max(0, r.km / mine.km - 1) : 0), high = Math.max(...g.map(worth)), top = g.find(r => worth(r) >= high - .02), peak = g.reduce((a, b) => !a || b.sim > a.sim ? b : a, null), k = r => r.km.toFixed(1) + ' km', t = $('a-t');
  t.textContent = ''; const add = (x, b) => { const e = b ? document.createElement('b') : document.createTextNode(''); e.textContent = x; t.append(e); };
  if (!adv.done) add('Başqa məsafələr sınanır… ' + (adv.all - adv.todo.length - 1) + '/' + adv.all);
  else if (!top) add('Bu ərazidə başqa məsafə də alınmadı. Başqa ərazi seç.');
  else if (top.me || (mine && top.sim - mine.sim < .03)) { add(k(mine), true); add(' bu ərazi üçün yaxşı seçimdir.'); if (peak.sim - mine.sim >= .02) add(` ${k(peak)} cəmi ${pc(peak) - pc(mine)}% artıq verir.`); }
  else { add(k(top), true); add(' daha oxunaqlı alınır: '); add(pc(top) + '%', true); add(mine ? `, ${k(mine)}-də isə ${pc(mine)}%.` : '. Seçdiyin məsafədə yer tapılmadı.'); }
  const best = adv.done && top && !(mine && top.sim - mine.sim < .03) ? top : adv.done ? g.find(r => r.me) : null;
  $('a-l').innerHTML = g.map((r, i) => `<button class="a${r.me ? ' me' : ''}${r === best ? ' top' : ''}" data-i="${i}" aria-pressed="${r === adv.on}"><span>${k(r)}${r.me ? '<em>seçdiyin</em>' : ''}</span><i style="width:${pc(r)}%"></i><b>${pc(r)}%</b></button>`).join('');
  $('a-l').querySelectorAll('.a').forEach(b => b.onclick = () => { const r = g[b.dataset.i], [res, q] = last; if (busy) return; adv.on = r; if (r.me) pick(0, true); else { const base = { ...res, extra: [r] }; show(base, q); last = [res, q]; pick(routes.length - 1, true); } drawAdvice(); if (innerWidth <= 860) $('info').scrollIntoView({ block: 'start' }); });
}

/* ---------- files and sharing ---------- */
let saver = null; self.claude?.use?.('downloads').then(d => saver = d, () => {});
const fname = (r, ext) => `${r.text.replace(/\s+/g, '-')}-${region.id}-${r.km.toFixed(1)}km.${ext}`;
async function save(name, data, type) {
  try { if (saver) await saver.save({ filename: name, data }); else if (self.claude) toast('Yükləmə bu görünüşdə işləmir'); else { const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); toast(name + ' yükləndi'); } } catch { toast('Fayl saxlanmadı'); }
}
const OSM = 'OpenStreetMap contributors';
$('gpx').onclick = () => { const r = routes[sel]; save(fname(r, 'gpx'), `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Kuce yazisi" xmlns="http://www.topografix.com/GPX/1/1">\n<metadata><copyright author="${OSM}"><license>https://www.openstreetmap.org/copyright</license></copyright></metadata>\n<trk><name>${esc(r.text)} ${r.km.toFixed(1)} km</name><trkseg>\n${r.line.map(p => `<trkpt lat="${p[1].toFixed(6)}" lon="${p[0].toFixed(6)}"/>`).join('\n')}\n</trkseg></trk>\n</gpx>`, 'application/gpx+xml'); };
$('tcx').onclick = () => {
  const r = routes[sel], g = new Live(r.xy), v = Core.MODES[r.mode].kmh / 3.6, T0 = Date.UTC(2027, 0, 1), pos = p => `<LatitudeDegrees>${p[1].toFixed(6)}</LatitudeDegrees><LongitudeDegrees>${p[0].toFixed(6)}</LongitudeDegrees>`, n = r.line.length - 1;
  save(fname(r, 'tcx'), `<?xml version="1.0" encoding="UTF-8"?>\n<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Courses><Course><Name>${esc(r.text.slice(0, 15))}</Name><Lap><TotalTimeSeconds>${Math.round(g.len / v)}</TotalTimeSeconds><DistanceMeters>${g.len.toFixed(1)}</DistanceMeters><BeginPosition>${pos(r.line[0])}</BeginPosition><EndPosition>${pos(r.line[n])}</EndPosition><Intensity>Active</Intensity></Lap><Track>\n${r.line.map((p, i) => `<Trackpoint><Time>${new Date(T0 + g.d[i] / v * 1000).toISOString()}</Time><Position>${pos(p)}</Position><DistanceMeters>${g.d[i].toFixed(1)}</DistanceMeters></Trackpoint>`).join('\n')}\n</Track></Course></Courses></TrainingCenterDatabase>`, 'application/vnd.garmin.tcx+xml');
};
$('png').onclick = async () => {
  const r = routes[sel], W = 1080, H = 1350, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W; c.height = H; x.fillStyle = '#1b1f22'; x.fillRect(0, 0, W, H);
  let a = 1e9, b = 1e9, e = -1e9, f = -1e9; for (const [u, v] of r.xy) { a = Math.min(a, u); e = Math.max(e, u); b = Math.min(b, -v); f = Math.max(f, -v); } const s = Math.min(900 / (e - a), 760 / (f - b)), ox = W / 2 - (a + e) / 2 * s, oy = 690 - (b + f) / 2 * s;
  x.setTransform(s, 0, 0, s, ox, oy); x.fillStyle = '#0a1826'; x.fill(layers.w); x.fillStyle = '#1b1f22'; x.fill(layers.l); x.fillStyle = '#1c2c22'; x.fill(layers.g); for (const [k, col, w] of [[5, '#292f33', 1.5], [6, '#2c3531', 1.5], [4, '#31383d', 2], [3, '#3a4247', 3], [2, '#49535a', 5], [1, '#5e6971', 7], [0, '#7a6248', 8]]) { x.strokeStyle = col; x.lineWidth = w / s; x.stroke(layers[k]); }
  x.setTransform(1, 0, 0, 1, 0, 0); let g = x.createLinearGradient(0, 0, 0, 260); g.addColorStop(0, '#0d0f11'); g.addColorStop(1, '#0d0f1100'); x.fillStyle = g; x.fillRect(0, 0, W, 260); g = x.createLinearGradient(0, 1080, 0, H); g.addColorStop(0, '#0d0f1100'); g.addColorStop(.5, '#0d0f11'); x.fillStyle = g; x.fillRect(0, 1080, W, 270);
  x.lineJoin = x.lineCap = 'round'; for (const [col, w] of [['#0b0d0e', 26], [COL[0], 15]]) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); r.xy.forEach((p, i) => { const q = [p[0] * s + ox, -p[1] * s + oy]; i ? x.lineTo(...q) : x.moveTo(...q); }); x.stroke(); }
  const F = '"Fira Sans Condensed","Arial Narrow",sans-serif', S = '"Fira Sans Extra Condensed","Arial Narrow",sans-serif'; x.fillStyle = '#ffffff'; x.textAlign = 'left'; x.font = 'italic 800 150px ' + S; x.fillText(r.text, 66, 170); x.font = 'italic 800 104px ' + S; x.fillText(r.km.toFixed(1) + ' km', 70, 1250); x.fillStyle = '#abb4ba'; x.font = '500 34px ' + F; x.fillText(region.name + ' · ' + { walk: 'yeriyiş', run: 'qaçış', bike: 'velosiped' }[r.mode], 70, 1300); x.textAlign = 'right'; x.font = '400 26px ' + F; x.fillText('Küçə yazısı', W - 70, 1262); x.fillText('© OpenStreetMap', W - 70, 1300);
  const blob = await new Promise(z => c.toBlob(z, 'image/png')), name = fname(r, 'png'), file = new File([blob], name, { type: 'image/png' });
  if (!saver && matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (err) { if (err.name === 'AbortError') return; } } save(name, blob, 'image/png');
};
$('files').onclick = () => $('out').showModal(); $('o-x').onclick = () => $('out').close();
for (const d of ['out', 'nav']) $(d).addEventListener('click', e => { if (e.target === $(d) || e.target.closest('.x, .go2 a')) $(d).close(); });
// Hand the way to the start over to a navigation app; on phones these links open the installed app
function guide() {
  const r = routes[sel]; if (!r) return; const [lon, lat] = r.line[0], to = lat.toFixed(6) + ',' + lon.toFixed(6), start = where(r.line[0]);
  $('n-g').href = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(to); $('n-w').href = 'https://waze.com/ul?ll=' + encodeURIComponent(to) + '&navigate=yes';
  $('n-p').textContent = 'Start: ' + start + (me ? '. Səndən ' + dist(Math.hypot(r.xy[0][0] - me.xy[0], r.xy[0][1] - me.xy[1])) + ' uzaqda.' : '.') + ' Çatanda bura qayıt və başla.'; $('nav').showModal();
}
$('there').onclick = guide; $('l-nav').onclick = guide;

// The whole route travels inside the link, so nothing has to be stored on a server
const AB = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function pack(r) { const pts = Shapes.thin(r.xy, 2.5).map(p => Core.toLL(...p)); let o = '', a = 0, b = 0; const put = v => { v = v < 0 ? -v * 2 - 1 : v * 2; do { const c = v & 31; v >>= 5; o += AB[c | (v ? 32 : 0)]; } while (v); }; for (const p of pts) { const x = Math.round(p[0] * 1e5), y = Math.round(p[1] * 1e5); put(x - a); put(y - b); a = x; b = y; } return ['1', region.id, r.mode, Math.round(r.sim * 100), encodeURIComponent(r.text), o].join('~'); }
function unpack(h) {
  const [v, id, md, sim, txt, o] = h.split('~'); if (v !== '1' || !regions.some(r => r.id === id) || !Core.MODES[md] || !o || o.length > 20000) return null; const n = []; let c = 0, sh = 0; for (const ch of o) { const k = AB.indexOf(ch); if (k < 0) return null; c += (k & 31) * 2 ** sh; sh += 5; if (!(k & 32)) { n.push(c % 2 ? -(c + 1) / 2 : c / 2); c = sh = 0; } }
  const line = []; let x = 0, y = 0; for (let i = 0; i + 1 < n.length; i += 2) { x += n[i]; y += n[i + 1]; line.push([x / 1e5, y / 1e5]); } const b = regions.find(r => r.id === id).box; if (line.length < 2 || line.some(p => !(p[0] > b[0] - .01 && p[0] < b[2] + .01 && p[1] > b[1] - .01 && p[1] < b[3] + .01))) return null;
  let text = 'Marşrut'; try { text = decodeURIComponent(txt).slice(0, 20) || text; } catch {} return { id, mode: md, sim: Math.min(1, Math.max(0, sim / 100 || 0)), text, line };
}
$('send').onclick = async () => {
  if (self.claude) return toast('Link yalnız saytın özündə işləyir'); const r = routes[sel], url = location.origin + location.pathname + '#r=' + pack(r), text = `${r.text}: ${r.km.toFixed(1)} km. Linki telefonda aç, marşrut hazırdır.`;
  if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ title: 'Küçə yazısı', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('Link kopyalandı. WhatsApp-da dostuna göndər.'); } catch { prompt('Linki kopyala:', url); }
};
function openShared(s) { Core.setRegion(region); const xy = s.line.map(p => toXY(...p)); let m = 0; for (let i = 1; i < xy.length; i++) m += Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]); const xs = xy.map(p => p[0]), ys = xy.map(p => p[1]), mid = Core.toLL((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2); $('m-' + s.mode).checked = true; sync(); show({ text: s.text, shared: true, here: [{ line: s.line, sim: s.sim, km: m / 1000, min: m / 1000 / Core.MODES[s.mode].kmh * 60, c: mid }], away: [] }, { mode: s.mode }); if (innerWidth <= 860) $('info').scrollIntoView({ block: 'start' }); }
const fromLink = () => { const m = /^#r=(.+)$/.exec(location.hash); return m ? unpack(m[1]) : null; };
addEventListener('hashchange', () => { const s = fromLink(); if (s && regions.length) { shared = s; setCity(s.id); open(s.id); } });
const setCity = id => { const e = document.querySelector(`#city [value="${id}"]`); if (e) e.checked = true; };

/* ---------- position ---------- */
const GEO = { 1: 'Yer icazəsi verilməyib. Brauzerdə bu sayt üçün yerə icazə ver.', 2: 'GPS siqnalı tapılmadı. Açıq yerdə yenidən yoxla.', 3: 'GPS cavab vermədi. Yenidən yoxla.' };
const inBox = (lon, lat) => { const b = region.box; return lon > b[0] && lon < b[2] && lat > b[1] && lat < b[3]; };
$('near').onclick = () => {
  if (!navigator.geolocation) { $('msg').textContent = 'Bu brauzer yeri göstərə bilmir.'; return; }
  $('near').disabled = true; $('msg').textContent = 'Yerin müəyyən edilir…';
  navigator.geolocation.getCurrentPosition(p => {
    $('near').disabled = false; const { longitude: x, latitude: y, accuracy } = p.coords;
    if (!inBox(x, y)) { $('msg').textContent = 'Sən ' + region.name + ' xəritəsindən kənardasan. Ərazini xəritədən seç.'; return; }
    me = { xy: toXY(x, y), acc: accuracy }; at = [x, y]; $('rad').value = Math.min(+$('rad').value, 2.5); sync(); $('msg').textContent = ''; if (last) show(last[0], last[1], true); find();
  }, e => { $('near').disabled = false; $('msg').textContent = self.claude ? 'Yer bu önizləmədə işləmir. GitHub Pages linkində işləyəcək.' : GEO[e.code]; }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 20000 });
};

/* ---------- live run ---------- */
const TURN = { left: ['Sola dön', 'M26 40V22a8 8 0 0 0-8-8H8M15 6l-8 8 8 8'], right: ['Sağa dön', 'M18 40V22a8 8 0 0 1 8-8h10M29 6l8 8-8 8'], back: ['Geri qayıt', 'M12 40V18a9 9 0 0 1 18 0v14M22 26l8 8 8-8'], ahead: ['Düz get', 'M22 40V8M12 18L22 7l10 11'], flag: ['', 'M12 40V7h20l-5 7 5 7H12'], warn: ['', 'M22 8v18M22 35v1'] };
let audio = null;
const beep = (n, f = 880) => { try { navigator.vibrate?.(n > 2 ? [250, 120, 250, 120, 250] : n > 1 ? [160, 100, 160] : 140); if (!audio) return; for (let i = 0; i < n; i++) { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .24; o.frequency.value = f; g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.001, t + .18); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .2); } } catch {} };
const wake = async () => { try { if (live && !live.lock) { live.lock = await navigator.wakeLock.request('screen'); live.lock.onrelease = () => { if (live) live.lock = null; }; } } catch {} };
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && wake());
function follow() { if (!live?.follow || !me) return; const box = $('live').getBoundingClientRect(), m = cv.getBoundingClientRect(), free = Math.max(120, Math.min(H, box.top - m.top)); view.s = live.zoom; view.x = me.xy[0]; view.y = -me.xy[1] + (H - free) / 2 / view.s; paint(); }
function card(icon, big, small, tone) { $('l-i').innerHTML = `<path d="${TURN[icon][1]}"/>`; $('l-b').textContent = big; $('l-s').textContent = small; $('live').dataset.tone = tone || ''; }
function startRun(sim) {
  const r = routes[sel]; if (!r) return; if (live) stopRun(); try { audio = audio || new (self.AudioContext || self.webkitAudioContext)(); audio.resume(); } catch {}
  live = { g: new Live(r.xy), r, t0: 0, follow: true, zoom: r.mode === 'bike' ? .55 : .9, trail: [], said: {}, sim: null, watch: null, lock: null };
  document.body.classList.add('run'); $('live').hidden = false; $('l-sim').hidden = !sim; $('l-nav').hidden = true; size(); wake(); card('ahead', 'GPS gözlənilir…', 'Açıq yerdə bir neçə saniyə çəkir'); stats(0, r.km * 1000);
  if (sim) { let s = 0; const v = Core.MODES[r.mode].kmh / 3.6 * 8, L = live.g.len; const step = () => { if (!live) return; s = Math.min(L, s + v * .25); const p = live.g.at(s), n = [Math.sin(s / 23) * 4, Math.cos(s / 31) * 4]; feed(p[0] + n[0], p[1] + n[1], 8); }; step(); live.sim = setInterval(step, 250); return; }
  if (!navigator.geolocation) return failRun('Bu brauzer yeri göstərə bilmir.');
  live.watch = navigator.geolocation.watchPosition(p => { if (p.coords.accuracy > 70) { if (live && !live.t0) card('ahead', 'GPS zəifdir', 'Dəqiqlik ' + Math.round(p.coords.accuracy) + ' m, açıq yerə çıx'); return; } feed(...toXY(p.coords.longitude, p.coords.latitude), p.coords.accuracy); },
    e => { if (e.code === 1 || self.claude) failRun(self.claude ? 'Canlı GPS bu önizləmədə işləmir, GitHub Pages linkində işləyəcək. Sınaq gedişinə baxa bilərsən.' : GEO[e.code]); else if (live) card('warn', 'GPS itdi', 'Siqnal gözlənilir…', 'bad'); }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 });
}
function failRun(t) { stopRun(); $('msg').textContent = t; $('msg').scrollIntoView({ block: 'nearest' }); }
function stats(done, left) { $('l-d').textContent = (done / 1000).toFixed(2); $('l-l').textContent = (left / 1000).toFixed(2); const t = live?.t0 ? Math.floor((Date.now() - live.t0) / 1000) : 0; $('l-t').textContent = (t >= 3600 ? Math.floor(t / 3600) + ':' : '') + String(Math.floor(t / 60) % 60).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); $('l-p').style.width = 100 * done / (done + left || 1) + '%'; }
function feed(x, y, acc) {
  if (!live) return; me = { xy: [x, y], acc }; const v = live.g.update(x, y, acc);
  $('l-nav').hidden = v.state !== 'go' || !!live.sim || v.d < 60;
  if (v.state === 'go') card('flag', 'Starta ' + dist(v.d), rot(v.dir) + ' tərəf get', '');
  else {
    if (!live.t0) { live.t0 = Date.now(); beep(2, 1040); }
    const q = live.trail[live.trail.length - 1]; if (!q || Math.hypot(q[0] - x, q[1] - y) > 4) live.trail.push([x, y]);
    if (v.state === 'done') { const L = live.g.len; card('flag', 'Bitdi!', live.r.text + ' yazıldı, ' + (L / 1000).toFixed(1) + ' km', 'ok'); stats(L, 0); if (!live.end) { live.end = true; beep(3, 1040); } clearInterval(live.sim); if (live.watch != null) navigator.geolocation.clearWatch(live.watch); }
    else if (v.state === 'off') { card('warn', 'Yoldan çıxdın', 'Marşrut ' + dist(v.d) + ' ' + rot(v.dir).replace(/[əa]$/, m => 'd' + m), 'bad'); if (v.alert) beep(3, 440); }
    else { const t = v.turn; if (v.back) beep(1, 1040); if (!t) card('flag', 'Finişə ' + dist(v.left), 'Düz get'); else { const near = t.in < 30; card(t.in > 250 ? 'ahead' : t.kind, near ? TURN[t.kind][0] : dist(t.in), near ? 'İndi' : 'sonra ' + TURN[t.kind][0].toLowerCase(), near ? 'now' : ''); const lead = live.r.mode === 'bike' ? 60 : 30; if (t.in < lead && !live.said[t.id]) { live.said[t.id] = 1; beep(t.kind === 'left' ? 1 : 2); } } stats(v.s, v.left); }
  }
  follow(); paint();
}
function stopRun() { if (!live) return; clearInterval(live.sim); if (live.watch != null) navigator.geolocation.clearWatch(live.watch); live.lock?.release?.().catch(() => {}); const sim = live.sim; live = null; if (sim) me = null; document.body.classList.remove('run'); $('live').hidden = true; nextAdvice(); size(); if (routes[sel]) frameOn(routes[sel].xy); }
$('run').onclick = () => startRun(false); $('try').onclick = () => startRun(true); $('l-x').onclick = stopRun;

/* ---------- start ---------- */
addEventListener('resize', () => { size(); follow(); }); sync(); size();
const get = f => fetch(f).then(r => { if (!r.ok) throw Error(f); return r.json(); }), button = (t, off) => { $('go').disabled = off; $('go').querySelector('span').textContent = t; };
async function open(id) {
  hush(); const n = ++load, dir = 'data/' + id + '/'; if (worker) { worker.terminate(); worker = null; } busy = false; $('go').querySelector('i').style.width = 0;
  region = regions.find(r => r.id === id); Core.setRegion(region); at = region.start; me = null; last = null; routes = []; sel = 0; layers = null; metro = []; $('list').innerHTML = ''; $('info').hidden = true; $('msg').textContent = ''; button('Küçələr yüklənir…', true);
  $('sub').textContent = region.name + ' küçələrində rəqəm və söz yaz'; const c = toXY(...region.center); view = { x: c[0] - (innerWidth > 860 ? 2200 : 0), y: -c[1], s: innerWidth > 860 ? .085 : .05 }; drawn = null; paint();
  try {
    const [b, mt, start] = await Promise.all([get(dir + 'base.json'), get(dir + 'metro.json'), get(dir + 'start.json').catch(() => null)]); if (n !== load) return;
    const g = { w: new Path2D, l: new Path2D, g: new Path2D, land: new Path2D }; g.land.rect(-9000, -30000, 42000, 40000);
    for (const r of b) { const p = g[r[0]]; for (let i = 1; i < r.length; i += 2) { const [x, y] = m5(r[i], r[i + 1]); i > 1 ? p.lineTo(x, -y) : p.moveTo(x, -y); } p.closePath(); }
    for (let i = 0; i < 8; i++) g[i] = new Path2D; layers = g; metro = mt.filter(s => !/^Y\d+$/.test(s[0])).map(s => [s[0].replace(/\s*\d+-c[iıuü]\s+çıxış$/, ''), ...toXY(s[1], s[2]), s[3] || 'm']);
    if (shared) openShared(shared); else if (start) show(start[0].r, start[0].q); drawn = null; paint();
    const [nodes, edges] = await Promise.all([get(dir + 'nodes.json'), get(dir + 'edges.json')]); if (n !== load) return;
    for (const e of edges) { const p = g[e[0]], a = m5(...nodes[e[2]]), z = m5(...nodes[e[3]]); p.moveTo(a[0], -a[1]); for (let i = 4; i < e.length; i += 2) { const q = m5(e[i], e[i + 1]); p.lineTo(q[0], -q[1]); } p.lineTo(z[0], -z[1]); }
    drawn = null; paint(); worker = new Worker('worker.js'); worker.onmessage = e => e.data.adv ? advised(e.data) : e.data.id === job && onmsg?.(e.data); onmsg = null; worker.postMessage({ nodes, edges, region }); button('Marşrut tap', false); if (!start && !shared) find();
  } catch (e) { if (n !== load) return; console.error(e); $('msg').textContent = 'Küçə məlumatı yüklənmədi. Səhifəni yenilə.'; button('Yüklənmədi', true); }
}
(async () => {
  try {
    const [all, ready] = await Promise.all([get('regions.json'), get('data/index.json')]); regions = all.filter(r => ready.includes(r.id));
    if (regions.length > 1) { $('city').hidden = false; $('city').style.gridTemplateColumns = `repeat(${regions.length},1fr)`; $('city').innerHTML = regions.map((r, i) => `<label><input type="radio" name="c" value="${r.id}"${i ? '' : ' checked'}>${r.name}</label>`).join(''); $('city').onchange = e => { shared = null; open(e.target.value); }; }
    shared = fromLink(); if (shared) setCity(shared.id); else if (location.hash.startsWith('#r=')) toast('Link natamamdır. Dostundan yenidən istə.'); open(shared ? shared.id : regions[0].id);
  } catch (e) { console.error(e); $('msg').textContent = 'Səhifə yüklənmədi. Yenilə.'; }
})();
}

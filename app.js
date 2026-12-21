{
const $ = i => document.getElementById(i), cv = $('map'), ctx = cv.getContext('2d'), base = document.createElement('canvas'), bx = base.getContext('2d');
const COL = ['--a', '--b', '--c', '--d', '--e', '--f', '--g'].map(v => getComputedStyle(document.documentElement).getPropertyValue(v).trim());
const { toXY } = Core, m5 = (a, b) => toXY((a + 4976000) / 1e5, (b + 4029000) / 1e5);
const KIND = [['Prospekt', '#ff7a3d', [1]], ['Küçə', '#f2cd4c', [2, 3]], ['Həyət və xidmət yolu', '#35c9b4', [4, 5]], ['Piyada yolu', '#7fc4ff', [6]], ['Pilləkən', '#ff8fb1', [7]]];
let W = 0, H = 0, dpr = 1, view = { x: 7500, y: -10000, s: .06 }, drawn = null, layers = null, metro = [], routes = [], sel = 0, at = [49.86, 40.385], worker, job = 0, busy = false, me = null, live = null, region = null, regions = [], load = 0;

/* ---------- map ---------- */
const mode = () => document.querySelector('[name=m]:checked').value;
const P = (x, y) => [(x - view.x) * view.s + W / 2, (-y - view.y) * view.s + H / 2];
const rot = d => ['şərqə', 'şimal-şərqə', 'şimala', 'şimal-qərbə', 'qərbə', 'cənub-qərbə', 'cənuba', 'cənub-şərqə'][(Math.round(d / (Math.PI / 4)) + 8) % 8], dist = m => m < 950 ? Math.max(10, Math.round(m / 10) * 10) + ' m' : (m / 1000).toFixed(1) + ' km';
const inv = (px, py) => [(px - W / 2) / view.s + view.x, -((py - H / 2) / view.s + view.y)];
function pad() { const wide = innerWidth > 860; return wide ? { l: 400, r: 70, t: 60, b: $('info').hidden ? 30 : $('info').offsetHeight + 40 } : { l: 20, r: 64, t: 34, b: 20 }; }
function size() { const wide = innerWidth > 860, box = wide ? document.body : $('side'); if ($('info').parentNode !== box) box.insertBefore($('info'), wide ? null : $('list')); const r = cv.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; for (const c of [cv, base]) { c.width = W * dpr; c.height = H * dpr; } drawn = null; paint(); }
function drawBase() {
  bx.setTransform(1, 0, 0, 1, 0, 0); bx.fillStyle = '#0f1c1f'; bx.fillRect(0, 0, base.width, base.height); if (!layers) return;
  const k = view.s * dpr; bx.setTransform(k, 0, 0, k, (W / 2 - view.x * view.s) * dpr, (H / 2 - view.y * view.s) * dpr);
  bx.fillStyle = '#14272a'; bx.fill(layers.land);
  bx.fillStyle = '#081113'; bx.fill(layers.w); bx.fillStyle = '#14272a'; bx.fill(layers.l); bx.fillStyle = '#17362f'; bx.fill(layers.g);
  bx.lineCap = 'round'; bx.lineJoin = 'round'; const s = view.s, px = v => v / s;
  const st = (c, col, w) => { bx.strokeStyle = col; bx.lineWidth = Math.max(px(w), 0); bx.stroke(layers[c]); };
  if (s > .13) { st(5, '#24393d', s > .4 ? 1.6 : .7); st(6, '#29443f', s > .4 ? 1.3 : .6); st(7, '#4a3f4a', 1.2); }
  if (s > .075) st(4, '#2a4247', s > .3 ? 2.2 : .8);
  st(3, '#304b50', s > .3 ? 3 : s > .1 ? 1.2 : .6); st(2, '#3b5a5f', s > .3 ? 4.5 : s > .1 ? 2 : 1); st(1, '#4a6d71', s > .3 ? 5.5 : s > .1 ? 2.6 : 1.4); st(0, '#6d6650', s > .3 ? 6 : 1.8);
  drawn = { ...view };
}
let raf = 0, idle = 0;
const paint = () => { if (!raf) raf = requestAnimationFrame(frame); };
function trace(line, f) { ctx.beginPath(); line.forEach((p, i) => { const q = P(...p); i ? ctx.lineTo(...q) : ctx.moveTo(...q); }); if (f !== 0) ctx.stroke(); }
function label(t, x, y, font, col) { ctx.font = font; ctx.textAlign = 'center'; ctx.lineWidth = 3.5; ctx.strokeStyle = '#0c1719'; ctx.strokeText(t, x, y); ctx.fillStyle = col; ctx.fillText(t, x, y); }
function frame() {
  raf = 0; if (!drawn) drawBase();
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#0f1c1f'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (drawn) { const k = view.s / drawn.s, ox = (W / 2 + (drawn.x - view.x) * view.s - W / 2 * k) * dpr, oy = (H / 2 + (drawn.y - view.y) * view.s - H / 2 * k) * dpr; ctx.setTransform(k, 0, 0, k, ox, oy); ctx.drawImage(base, 0, 0);
    if (drawn.x !== view.x || drawn.y !== view.y || drawn.s !== view.s) { clearTimeout(idle); idle = setTimeout(() => { drawn = null; paint(); }, 110); } }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.lineCap = ctx.lineJoin = 'round';
  // search area
  if (!live) { const c = P(...toXY(...at)), R = $('rad').value * 1000 * view.s; ctx.beginPath(); ctx.arc(...c, R, 0, 7); ctx.fillStyle = '#ffffff09'; ctx.fill(); ctx.setLineDash([5, 6]); ctx.lineWidth = 1.5; ctx.strokeStyle = '#cfe3e0aa'; ctx.stroke(); ctx.setLineDash([]); }
  const F = '"Fira Sans Condensed","Arial Narrow",sans-serif';
  if (view.s > .045) { const put = []; for (const [n, x, y] of metro) { const q = P(x, y); if (q[0] < -40 || q[1] < -20 || q[0] > W + 40 || q[1] > H + 20 || put.some(o => Math.abs(o[0] - q[0]) < 92 && Math.abs(o[1] - q[1]) < 18)) continue; put.push(q); ctx.beginPath(); ctx.arc(...q, 2.5, 0, 7); ctx.fillStyle = '#9db4b3'; ctx.fill(); label(n, q[0], q[1] - 7, '500 13px ' + F, '#b4c8c6'); } }
  const order = routes.map((_, i) => i).filter(i => i !== sel && !live); if (routes[sel]) order.push(sel);
  for (const i of order) {
    const r = routes[i], on = i === sel, col = COL[i];
    ctx.strokeStyle = '#0a1214'; ctx.lineWidth = on ? 9 : 5; ctx.globalAlpha = on ? .9 : .5; trace(r.xy); ctx.globalAlpha = on ? 1 : .75; ctx.strokeStyle = col; ctx.lineWidth = on ? 5 : 2.5; trace(r.xy); ctx.globalAlpha = 1;
    if (!on) { const q = P(...toXY(...r.c)); badge(q, r.name, col); }
  }
  const r = routes[sel];
  if (r) {
    if ($('tg').checked) { ctx.setLineDash([3, 6]); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; trace(r.txy); ctx.setLineDash([]); }
    // direction arrows and kilometre marks
    for (const pass of [0, 1]) {
    let d = 0, nextA = 160 / view.s, km = 1; const step = r.km > 24 ? 5 : r.km > 12 ? 2 : 1; km = step;
    for (let i = 1; i < r.xy.length; i++) { const a = r.xy[i - 1], b = r.xy[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      while (!pass && d + l >= nextA) { const t = (nextA - d) / l, q = P(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), g = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); ctx.save(); ctx.translate(...q); ctx.rotate(g); ctx.beginPath(); ctx.moveTo(-3, -4); ctx.lineTo(3, 0); ctx.lineTo(-3, 4); ctx.strokeStyle = '#0c1719'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore(); nextA += 90 / view.s; }
      while (pass && d + l >= km * 1000) { const t = (km * 1000 - d) / l, q = P(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); ctx.beginPath(); ctx.arc(...q, 10, 0, 7); ctx.fillStyle = '#0c1719'; ctx.fill(); ctx.strokeStyle = COL[sel]; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.font = '600 13px ' + F; ctx.textAlign = 'center'; ctx.fillText(km, q[0], q[1] + 4.5); km += step; }
      d += l; }
    }
    if (live) { ctx.strokeStyle = '#ffffffcc'; ctx.lineWidth = 3; if (live.trail.length > 1) trace(live.trail); }
    badge(P(...r.xy[r.xy.length - 1]), 'Son', '#eef5f3'); badge(P(...r.xy[0]), 'Start', '#eef5f3');
  }
  if (me) { const q = P(...me.xy); ctx.beginPath(); ctx.arc(...q, Math.max(12, Math.min(200, (me.acc || 0) * view.s)), 0, 7); ctx.fillStyle = '#4da3ff33'; ctx.fill(); ctx.beginPath(); ctx.arc(...q, 8, 0, 7); ctx.fillStyle = '#4da3ff'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke(); }
}
function badge(q, t, col) { ctx.font = '700 14px "Fira Sans Condensed","Arial Narrow",sans-serif'; const w = Math.max(24, ctx.measureText(t).width + 14); ctx.beginPath(); ctx.roundRect(q[0] - w / 2, q[1] - 12, w, 24, 12); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = '#0c1719'; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#0c1719'; ctx.textAlign = 'center'; ctx.fillText(t, q[0], q[1] + 5); }
function zoom(f, px = W / 2, py = H / 2) { const s = Math.max(.02, Math.min(1.6, view.s * f)), k = 1 / view.s - 1 / s; view.x += (px - W / 2) * k; view.y += (py - H / 2) * k; view.s = s; paint(); }
function frameOn(xy) { const p = pad(); let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of xy) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, -y); d = Math.max(d, -y); } const s = Math.min((W - p.l - p.r) / (c - a), (H - p.t - p.b) / (d - b), 1) * .92; view.s = s; view.x = (a + c) / 2 - ((p.l - p.r) / 2) / s; view.y = (b + d) / 2 - ((p.t - p.b) / 2) / s; paint(); }

const ptr = new Map(); let moved = 0;
cv.addEventListener('pointerdown', e => { try { cv.setPointerCapture(e.pointerId); } catch {} ptr.set(e.pointerId, [e.offsetX, e.offsetY]); if (ptr.size === 1) moved = 0; });
cv.addEventListener('pointermove', e => {
  const o = ptr.get(e.pointerId); if (!o) return; const n = [e.offsetX, e.offsetY];
  if (ptr.size === 1) { moved += Math.hypot(n[0] - o[0], n[1] - o[1]); if (moved > 5) { if (live) live.follow = false; view.x -= (n[0] - o[0]) / view.s; view.y -= (n[1] - o[1]) / view.s; paint(); } }
  else { moved = 99; const q = [...ptr.entries()].find(([k]) => k !== e.pointerId)[1], d0 = Math.hypot(o[0] - q[0], o[1] - q[1]), d1 = Math.hypot(n[0] - q[0], n[1] - q[1]); view.x -= (n[0] - o[0]) / 2 / view.s; view.y -= (n[1] - o[1]) / 2 / view.s; if (d0 > 5) zoom(d1 / d0, (n[0] + q[0]) / 2, (n[1] + q[1]) / 2); }
  ptr.set(e.pointerId, n);
});
cv.addEventListener('pointerup', e => { const solo = ptr.size === 1; ptr.delete(e.pointerId); if (solo && moved <= 5) tap(e.offsetX, e.offsetY); });
cv.addEventListener('pointercancel', e => ptr.delete(e.pointerId));
cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016)), e.offsetX, e.offsetY); }, { passive: false });
function tap(px, py) {
  if (live) return;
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
const far = r => me ? '<br>starta ' + dist(Math.hypot(r.xy[0][0] - me.xy[0], r.xy[0][1] - me.xy[1])) : '';
let last = null;
function show(res, q, keep) {
  last = [res, q];
  routes = [...res.here.map(r => ({ ...r, g: 0 })), ...res.away.map(r => ({ ...r, g: 1 }))].map((r, i) => ({ ...r, name: 'ABCDEFG'[i], xy: r.line.map(p => toXY(...p)), txy: r.target.map(p => toXY(...p)), where: where(r.c), mode: q.mode, text: res.text }));
  const row = (r, i) => `<button class="r" data-i="${i}" style="--k:${COL[i]}"><em>${r.name}</em>${thumb(r, COL[i])}<span><strong></strong><small>${r.km.toFixed(1)} km · ${time(r.min)}${far(r)}</small></span><b>${Math.round(r.sim * 100)}%</b></button>`;
  const sec = (t, g, none) => `<h2>${t}</h2>` + (routes.some(r => r.g === g) ? routes.map((r, i) => r.g === g ? row(r, i) : '').join('') : `<p class="none">${none}</p>`);
  $('list').innerHTML = sec('Seçdiyin ərazidə', 0, 'Bu ərazidə uyğun yer tapılmadı. Məsafəni azalt və ya radiusu böyüt.') + sec('Digər ərazilərdə', 1, res.partial ? 'Axtarılır…' : 'Başqa uyğun yer tapılmadı.');
  document.querySelectorAll('.r').forEach(b => { b.querySelector('strong').textContent = routes[b.dataset.i].where; b.onclick = () => pick(+b.dataset.i, true); });
  if (routes.length) pick(keep && sel < routes.length ? sel : 0, !keep); else { $('info').hidden = true; paint(); }
}
function pick(i, move) {
  sel = i; const r = routes[i]; document.querySelectorAll('.r').forEach(b => b.setAttribute('aria-pressed', +b.dataset.i === i));
  $('info').hidden = false; $('i-s').textContent = Math.round(r.sim * 100) + '%'; $('i-k').textContent = r.km.toFixed(1) + ' km'; $('i-t').textContent = time(r.min); $('i-tl').textContent = Core.MODES[r.mode].kmh + ' km/saatla';
  const parts = KIND.map(([n, c, k]) => [n, c, k.reduce((a, j) => a + r.kinds[j], 0) / r.km / 10]).filter(p => p[2] >= .5);
  $('mix').innerHTML = '<i>' + parts.map(p => `<u style="width:${p[2]}%;background:${p[1]}"></u>`).join('') + '</i>' + parts.map(p => `<span style="--q:${p[1]}">${p[0]} ${Math.round(p[2])}%</span>`).join(' ');
  if (move) frameOn(r.xy); paint();
}
$('tg').onchange = paint;

/* ---------- form ---------- */
const RULES = { walk: 'Magistral və tunel çıxarılıb.', run: 'Magistral, tunel və pilləkən çıxarılıb.', bike: 'Magistral, tunel, pilləkən və piyada yolu çıxarılıb. Birtərəfli küçələrdə yalnız icazəli istiqamət.' };
function sync() { $('kmo').textContent = $('km').value + ' km'; $('rado').textContent = String($('rad').value).replace('.', ',') + ' km'; $('rules').textContent = RULES[mode()]; $('stl').hidden = mode() !== 'walk'; }
function stale() { if (routes.length && !busy) $('msg').textContent = 'Parametrlər dəyişib. Yenidən axtar.'; }
document.querySelectorAll('#side input').forEach(e => e.addEventListener('input', () => { sync(); stale(); paint(); }));
$('text').addEventListener('keydown', e => { if (e.key === 'Enter') find(); });
const query = () => ({ text: $('text').value, mode: mode(), km: +$('km').value, radius: $('rad').value * 1000, at, opt: { noPrimary: $('np').checked, noService: $('ns').checked, steps: mode() === 'walk' && !$('st').checked } });
function find() {
  if (busy || !worker) return; const q = query(), up = Core.clean(q.text.trim()), bad = [...new Set([...up].filter(c => !/[A-Z0-9ƏÖÜĞŞÇİ ]/.test(c)))];
  if (bad.length) { $('msg').textContent = 'Bu işarələr hələ yoxdur: ' + bad.join(' ') + '. Rəqəm və Azərbaycan hərfləri yaz.'; return; }
  if (!up.replace(/ /g, '')) { $('msg').textContent = 'Əvvəl rəqəm və ya söz yaz.'; $('text').focus(); return; }
  busy = true; let part = false; $('msg').textContent = ''; $('go').disabled = true; $('go').querySelector('span').textContent = 'Küçələr yoxlanılır… 0%'; worker.postMessage({ q, id: ++job });
  worker.onmessage = ({ data: d }) => {
    if (d.p != null) { $('go').querySelector('i').style.width = d.p * 100 + '%'; $('go').querySelector('span').textContent = 'Küçələr yoxlanılır… ' + Math.round(d.p * 100) + '%'; return; }
    if (d.part) { show(d.part, q); part = true; return; }
    busy = false; $('go').disabled = false; $('go').querySelector('i').style.width = 0; $('go').querySelector('span').textContent = 'Marşrut tap';
    if (d.err || !d.r || d.r.error) { $('msg').textContent = 'Axtarış alınmadı. Yenidən yoxla.'; console.error(d.err); return; } show(d.r, q, part); if (!part && innerWidth <= 860 && routes.length) $('info').scrollIntoView({ block: 'start' });
  };
}
$('go').onclick = find;

/* ---------- GPX ---------- */
let saver = null; self.claude?.use?.('downloads').then(d => saver = d, () => {});
$('gpx').onclick = async () => {
  const r = routes[sel], f = `${r.text}-baki-${r.name}-${r.km.toFixed(1)}km.gpx`, x = `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Kuce yazisi" xmlns="http://www.topografix.com/GPX/1/1">\n<metadata><copyright author="OpenStreetMap contributors"><license>https://www.openstreetmap.org/copyright</license></copyright></metadata>\n<trk><name>${r.text} ${r.name}</name><trkseg>\n${r.line.map(p => `<trkpt lat="${p[1].toFixed(6)}" lon="${p[0].toFixed(6)}"/>`).join('\n')}\n</trkseg></trk>\n</gpx>`;
  try { if (saver) await saver.save({ filename: f, data: x }); else if (self.claude) { $('msg').textContent = 'Yükləmə bu görünüşdə işləmir. Səhifəni öz hesabınla aç.'; $('msg').scrollIntoView({ block: 'nearest' }); } else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([x], { type: 'application/gpx+xml' })); a.download = f; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } } catch (e) { $('msg').textContent = 'GPX saxlanmadı.'; }
};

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
  document.body.classList.add('run'); $('live').hidden = false; $('l-sim').hidden = !sim; size(); wake(); card('ahead', 'GPS gözlənilir…', 'Açıq yerdə bir neçə saniyə çəkir'); stats(0, r.km * 1000);
  if (sim) { let s = 0; const v = Core.MODES[r.mode].kmh / 3.6 * 8, L = live.g.len; const step = () => { if (!live) return; s = Math.min(L, s + v * .25); const p = live.g.at(s), n = [Math.sin(s / 23) * 4, Math.cos(s / 31) * 4]; feed(p[0] + n[0], p[1] + n[1], 8); }; step(); live.sim = setInterval(step, 250); return; }
  if (!navigator.geolocation) return failRun('Bu brauzer yeri göstərə bilmir.');
  live.watch = navigator.geolocation.watchPosition(p => { if (p.coords.accuracy > 70) { if (live && !live.t0) card('ahead', 'GPS zəifdir', 'Dəqiqlik ' + Math.round(p.coords.accuracy) + ' m, açıq yerə çıx'); return; } feed(...toXY(p.coords.longitude, p.coords.latitude), p.coords.accuracy); },
    e => { if (e.code === 1 || self.claude) failRun(self.claude ? 'Canlı GPS bu önizləmədə işləmir, GitHub Pages linkində işləyəcək. Sınaq gedişinə baxa bilərsən.' : GEO[e.code]); else if (live) card('warn', 'GPS itdi', 'Siqnal gözlənilir…', 'bad'); }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 });
}
function failRun(t) { stopRun(); $('msg').textContent = t; $('msg').scrollIntoView({ block: 'nearest' }); }
function stats(done, left) { $('l-d').textContent = (done / 1000).toFixed(2); $('l-l').textContent = (left / 1000).toFixed(2); const t = live?.t0 ? Math.floor((Date.now() - live.t0) / 1000) : 0; $('l-t').textContent = (t >= 3600 ? Math.floor(t / 3600) + ':' : '') + String(Math.floor(t / 60) % 60).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); $('l-p').style.width = 100 * done / (done + left || 1) + '%'; }
function feed(x, y, acc) {
  if (!live) return; me = { xy: [x, y], acc }; const v = live.g.update(x, y, acc);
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
function stopRun() { if (!live) return; clearInterval(live.sim); if (live.watch != null) navigator.geolocation.clearWatch(live.watch); live.lock?.release?.().catch(() => {}); const sim = live.sim; live = null; if (sim) me = null; document.body.classList.remove('run'); $('live').hidden = true; size(); if (routes[sel]) frameOn(routes[sel].xy); }
$('run').onclick = () => startRun(false); $('try').onclick = () => startRun(true); $('l-x').onclick = stopRun;

/* ---------- start ---------- */
addEventListener('resize', () => { size(); follow(); }); sync(); size();
const get = f => fetch(f).then(r => { if (!r.ok) throw Error(f); return r.json(); }), button = (t, off) => { $('go').disabled = off; $('go').querySelector('span').textContent = t; };
async function open(id) {
  const n = ++load, dir = 'data/' + id + '/'; if (worker) { worker.terminate(); worker = null; } busy = false; $('go').querySelector('i').style.width = 0;
  region = regions.find(r => r.id === id); Core.setRegion(region); at = region.start; me = null; last = null; routes = []; sel = 0; layers = null; metro = []; $('list').innerHTML = ''; $('info').hidden = true; $('msg').textContent = ''; button('Küçələr yüklənir…', true);
  $('sub').textContent = region.name + ' küçələrində rəqəm və söz yaz'; const c = toXY(...region.center); view = { x: c[0] - (innerWidth > 860 ? 2200 : 0), y: -c[1], s: innerWidth > 860 ? .085 : .05 }; drawn = null; paint();
  try {
    const [b, mt, start] = await Promise.all([get(dir + 'base.json'), get(dir + 'metro.json'), get(dir + 'start.json').catch(() => null)]); if (n !== load) return;
    const g = { w: new Path2D, l: new Path2D, g: new Path2D, land: new Path2D }; g.land.rect(-9000, -30000, 42000, 40000);
    for (const r of b) { const p = g[r[0]]; for (let i = 1; i < r.length; i += 2) { const [x, y] = m5(r[i], r[i + 1]); i > 1 ? p.lineTo(x, -y) : p.moveTo(x, -y); } p.closePath(); }
    for (let i = 0; i < 8; i++) g[i] = new Path2D; layers = g; metro = mt.map(s => [s[0].replace(/\s*\d+-c[iıuü]\s+çıxış$/, ''), ...toXY(s[1], s[2]), s[3] || 'm']);
    if (start) show(start[0].r, start[0].q); drawn = null; paint();
    const [nodes, edges] = await Promise.all([get(dir + 'nodes.json'), get(dir + 'edges.json')]); if (n !== load) return;
    for (const e of edges) { const p = g[e[0]], a = m5(...nodes[e[2]]), z = m5(...nodes[e[3]]); p.moveTo(a[0], -a[1]); for (let i = 4; i < e.length; i += 2) { const q = m5(e[i], e[i + 1]); p.lineTo(q[0], -q[1]); } p.lineTo(z[0], -z[1]); }
    drawn = null; paint(); worker = new Worker('worker.js'); worker.postMessage({ nodes, edges, region }); button('Marşrut tap', false); if (!start) find();
  } catch (e) { if (n !== load) return; console.error(e); $('msg').textContent = 'Küçə məlumatı yüklənmədi. Səhifəni yenilə.'; button('Yüklənmədi', true); }
}
(async () => {
  try {
    const [all, ready] = await Promise.all([get('regions.json'), get('data/index.json')]); regions = all.filter(r => ready.includes(r.id));
    if (regions.length > 1) { $('city').hidden = false; $('city').style.gridTemplateColumns = `repeat(${regions.length},1fr)`; $('city').innerHTML = regions.map((r, i) => `<label><input type="radio" name="c" value="${r.id}"${i ? '' : ' checked'}>${r.name}</label>`).join(''); $('city').onchange = e => open(e.target.value); }
    open(regions[0].id);
  } catch (e) { console.error(e); $('msg').textContent = 'Səhifə yüklənmədi. Yenilə.'; }
})();
}

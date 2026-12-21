// Checks every ready city: routes must be unbroken and must obey the rules of their travel mode.
// Also replays live guidance along each route. Run: node scripts/check.js
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const { Core } = require('../core.js'), { Live } = require('../live.js'), { Shapes } = require('../shapes.js');
const read = f => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
let routes = 0, bad = 0; const fail = m => { bad++; console.log('  FAIL', m); };
for (const region of read('regions.json').filter(r => read('data/index.json').includes(r.id))) {
  Core.setRegion(region); const c = new Core.City(read(`data/${region.id}/nodes.json`), read(`data/${region.id}/edges.json`)); let found = 0;
  for (const [text, mode, km, opt, shape] of [['2027', 'walk', 5, { steps: false }], ['2027', 'run', 7, { noPrimary: true }], ['2027', 'bike', 14, { noService: true }], ['ŞƏN', 'run', 7, {}], ['BAKI 2027', 'run', 16, {}], ['urek', 'run', 5, {}, 1], ['buta', 'bike', 9, {}, 1], ['ulduz', 'walk', 6, {}, 1]]) {
    const r = Core.search(c, { text, name: text, strokes: shape && Shapes.tidy(Shapes.SHAPES[text][1]), mode, km, radius: 3000, at: region.start, opt }), all = [...r.here, ...r.away]; found += all.length;
    console.log(region.id, text, mode, all.map(x => `${Math.round(x.sim * 100)}%/${x.km.toFixed(1)}km`).join(' ') || 'no routes');
    // pull each first route sideways; the edited route must obey the same rules
    if (all[0]) { const x = all[0], p = Core.toXY(...x.line[x.line.length >> 1]), g = new Live(x.line.map(q => Core.toXY(...q))), e = Core.edit(c, x, g.near(...p, 0, g.len).s, p[0] + 140, p[1] + 90); if (e) all.push(e); else console.log('  edit found no way'); }
    for (const x of all) {
      routes++; let prev = null;
      for (const s of x.edges) {
        const e = c.E[Math.abs(s) - 1], a = s > 0 ? e.a : e.b, bike = mode === 'bike';
        if (prev !== null && prev !== a) fail('gap'); prev = s > 0 ? e.b : e.a;
        if (e.c === 0 || (e.c === 7 && (mode !== 'walk' || opt.steps === false)) || (opt.noPrimary && e.c === 1) || (opt.noService && e.c === 5) || (e.f & (bike ? 8 : 4)) || (bike && e.c === 6 && !(e.f & 16)) || (bike && e.f & 1 && !(e.f & 32) && s < 0)) fail(`rule: ${mode} on class ${e.c} flags ${e.f}`);
      }
      const g = new Live(x.line.map(p => Core.toXY(...p))); let alarms = 0;
      for (let s = 0; s <= g.len; s += 3) { const v = g.update(...g.at(s)); if (v.alert) alarms++; if (v.state === 'on' && Math.abs(v.s - s) > 60) { fail('live progress'); break; } }
      if (!g.done || alarms) fail('live guidance');
    }
  }
  if (!found) fail(region.id + ': no routes at all');
}
console.log(`${routes} routes, ${bad} problems`); process.exit(bad ? 1 : 0);

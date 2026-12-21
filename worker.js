importScripts('core.js');
let city;
onmessage = ({ data: d }) => {
  try {
    if (d.nodes) { Core.setRegion(d.region); city = new Core.City(d.nodes, d.edges); return; }
    if (d.edit) { postMessage({ id: d.id, edited: Core.edit(city, d.edit.r, d.edit.s, d.edit.x, d.edit.y) }); return; }
    if (d.adv) { postMessage({ adv: d.adv, km: d.q.km, best: Core.search(city, { ...d.q, only: true, tries: d.q.km <= 10 ? 36 : 16 }).here?.[0] || null }); return; }
    const r = Core.search(city, d.q, v => postMessage({ id: d.id, p: v }), part => postMessage({ id: d.id, part }));
    postMessage({ id: d.id, r });
  } catch (e) { postMessage({ id: d.id, adv: d.adv, err: String(e && e.message || e) }); }
};

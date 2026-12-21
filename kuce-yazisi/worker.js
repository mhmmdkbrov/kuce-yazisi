importScripts('core.js');
let city;
onmessage = ({ data: d }) => {
  try {
    if (d.nodes) { Core.setRegion(d.region); city = new Core.City(d.nodes, d.edges); return; }
    const t = Date.now(), r = Core.search(city, d.q, v => postMessage({ id: d.id, p: v }), part => postMessage({ id: d.id, part }));
    postMessage({ id: d.id, r, ms: Date.now() - t });
  } catch (e) { postMessage({ id: d.id, err: String(e && e.message || e) }); }
};

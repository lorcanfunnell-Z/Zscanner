// A gallery built from a fixed list of photos for ANY chocoprint model, so two models can be compared on the same
// references (9 Dec 2026). PRINT=<folder with model.json> OUT=<gallery.json> FRESH=all | none | 13,22,... (chocolates whose
// fresh third-batch reference photos are left OUT). Photos: 30 of the 20 Oct recordings per mark (evenly spread), every
// first-batch reference photo (28 Oct, 3 Nov) and the fresh ones FRESH allows; way up known for the reference rounds.
const { fs, path, tf, ROOT, MKS, mk, ZOOM, toTensor } = require("./lib/common.js");
const { zoomView } = require("./lib/crops.js");
const { loadData, attachRotations } = require("./lib/data.js");
const LAB = path.join(ROOT, "experiments/quarter-real"), WAY = { "slope-towards": 2, "slope-right": 3, "slope-left": 1, away: 0 };
(async () => {
  const model = await tf.loadLayersModel("file://" + path.resolve(ROOT, process.env.PRINT, "model.json")), FRESH = process.env.FRESH || "all", out = new Set(FRESH.split(","));
  const { train } = loadData({ synth: false, tests: false, quiet: true }); await attachRotations(train, process.env.QUARTER);
  const items = [];
  for (const m of MKS) { const l = train.filter(a => a.cls !== "none" && Array.isArray(a.box) && mk(a.cls) === m), step = Math.max(1, l.length / 30); for (let i = 0; i < l.length && items.length < 1e9 && i / step < 30; i += step) items.push(l[Math.floor(i)]); }
  const L = JSON.parse(fs.readFileSync(path.join(LAB, "sims.json"))), QC = JSON.parse(fs.readFileSync(path.join(LAB, "qc.json"))); QC.zwhite.q = 0;
  for (const a of L) { if (!/^ref /.test(a.set) || !(a.way in WAY)) continue; const fresh = /2026-11-(25|30)/.test(a.set);
    if (fresh && (FRESH === "none" || out.has(a.cls))) continue;
    items.push({ file: a.file, cls: a.cls, box: [.13, .13, .87, .87], rot: -a.ea + 90 * ((QC[a.cls].q + WAY[a.way]) % 4) }); }
  const entries = [];
  for (let i = 0; i < items.length; i += 32) { const b = items.slice(i, i + 32); const x = toTensor(await Promise.all(b.map(a => zoomView(a, false, { gray: true }))));
    const e = tf.tidy(() => { const v = model.predict(x); return v.div(tf.norm(v, 2, -1, true).add(1e-9)); }); e.arraySync().forEach((v, j) => entries.push([mk(b[j].cls), v.map(t => Math.round(t * 1e3) / 1e3)])); tf.dispose([x, e]); }
  fs.mkdirSync(path.dirname(path.resolve(ROOT, process.env.OUT)), { recursive: true });
  fs.writeFileSync(path.resolve(ROOT, process.env.OUT), JSON.stringify({ marks: MKS, zoom: ZOOM, gray: true, entries, sources: [{ session: `rebuilt 9 Dec 2026: recordings (30 per mark) + reference rounds, fresh=${FRESH}`, added: entries.length }] }));
  console.log(`gallery of ${entries.length} references -> ${process.env.OUT}`);
})().catch(e => { console.error(e); process.exit(1); });

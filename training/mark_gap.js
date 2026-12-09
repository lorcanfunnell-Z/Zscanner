// Chocoprint gap (best mark minus runner-up) on NON-locked data, for choosing the mark-check threshold of a model
// without touching the locked set. Chocolates: tests/test-8..12 close-ups. Nothing: training-photos-wide/none, cropped
// where the live finder puts its box. Usage: MODEL=<folder> OUT=<json> node training/mark_gap.js
const { fs, path, tf, ROOT, S, toTensor } = require("./lib/common.js");
const { view } = require("./lib/view.js");
const { readerCrop, zoomView } = require("./lib/crops.js");
const { printScores } = require("./lib/evaluate.js");
const { edgeAngle } = require("./align_lib.js");
const M = path.resolve(ROOT, process.env.MODEL || "app/model6");
const jpgs = d => fs.existsSync(d) ? fs.readdirSync(d).filter(f => /\.(jpe?g|png)$/i.test(f)).map(f => path.join(d, f)) : [];
(async () => {
  const items = [];
  for (const t of [8, 9, 10, 11, 12]) { const d = path.join(ROOT, `tests/test-${t}/closeup`); if (!fs.existsSync(d)) continue;
    for (const c of fs.readdirSync(d)) for (const f of jpgs(path.join(d, c))) items.push({ set: c === "none" ? "nothing-closeup" : "choc", src: `test-${t}`, file: f, box: [.13, .13, .87, .87] }); }
  const finder = await tf.loadLayersModel("file://" + path.join(ROOT, "app/model6/finder/model.json"));
  const none = jpgs(path.join(ROOT, "training-photos-wide/none"));
  for (let i = 0; i < none.length; i += 32) { const b = none.slice(i, i + 32); const x = toTensor(await Promise.all(b.map(f => view(f, .5, .5, 1))));
    const [po, pb] = tf.tidy(() => finder.predict(x)); const O = po.arraySync(), B = pb.arraySync(); tf.dispose([x, po, pb]);
    b.forEach((f, k) => { const [cx, cy, s] = B[k]; items.push({ set: "nothing", obj: O[k][0], file: f, box: [cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2] }); }); }
  const quarter = await tf.loadLayersModel("file://" + path.join(M, "quarter/model.json")), pm = await tf.loadLayersModel("file://" + path.join(M, "print/model.json"));
  const gal = JSON.parse(fs.readFileSync(path.join(M, "gallery.json"))); const norm = t => t.div(tf.norm(t, 2, -1, true).add(1e-9)); const out = [];
  for (let i = 0; i < items.length; i += 16) {
    const b = items.slice(i, i + 16);
    const es = await Promise.all(b.map(async a => { const [cx, cy, s] = readerCrop(a, false); return edgeAngle(new Uint8Array(await view(a.file, cx, cy, s, {})), S).angle; }));
    const xq = toTensor(await Promise.all(b.map((a, j) => { const [cx, cy, s] = readerCrop(a, false); return view(a.file, cx, cy, s, { angle: -es[j] }); })));
    const q = quarter.predict(xq).arraySync(); xq.dispose();
    b.forEach((a, j) => { a.rot = -es[j] + 90 * q[j].indexOf(Math.max(...q[j])); });
    const x2 = toTensor(await Promise.all(b.map(a => zoomView(a, false, { gray: !!gal.gray })))); const e = norm(pm.predict(x2)); const E = e.arraySync(); tf.dispose([x2, e]);
    b.forEach((a, j) => { const s = Object.entries(printScores(E[j], gal.entries, 20, 3).byMark).sort((u, w) => w[1] - u[1]);
      out.push({ set: a.set, src: a.src, obj: a.obj, file: path.relative(ROOT, a.file), mark: s[0][0], sim: +s[0][1].toFixed(4), gap: +(s[0][1] - s[1][1]).toFixed(4) }); });
  }
  fs.writeFileSync(path.resolve(ROOT, process.env.OUT), JSON.stringify(out)); console.log("wrote", out.length);
})().catch(e => { console.error(e); process.exit(1); });

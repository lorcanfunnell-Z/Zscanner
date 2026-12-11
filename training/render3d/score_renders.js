// Scores rendered chocolates with the live models, as the photo track scores a close-up, but with the finder's own box.
// Usage: DIR=experiments/render3d/pilot VIEWS=experiments/render3d/pilot.json [MODEL=app/model6] node training/render3d/score_renders.js
const { fs, path, tf, ROOT, S, IDS, toTensor, mk } = require("../../training/lib/common.js");
const { view } = require("../../training/lib/view.js");
const { readerCrop, zoomView } = require("../../training/lib/crops.js");
const { printScores, combine } = require("../../training/lib/evaluate.js");
const { edgeAngle } = require("../../training/align_lib.js");
const M = path.resolve(ROOT, process.env.MODEL || "app/model6"), DIR = path.resolve(ROOT, process.env.DIR), V = JSON.parse(fs.readFileSync(path.resolve(ROOT, process.env.VIEWS)));
const SH = ["dark", "milk", "white", "milkwhite"];
(async () => {
  const items = V.filter(v => fs.existsSync(path.join(DIR, v.file))).map(v => ({ ...v, path: path.join(DIR, v.file) }));
  const finder = await tf.loadLayersModel("file://" + path.join(M, "finder/model.json"));
  for (let i = 0; i < items.length; i += 32) { const b = items.slice(i, i + 32); const x = toTensor(await Promise.all(b.map(a => view(a.path, .5, .5, 1))));
    const [po, pb] = tf.tidy(() => finder.predict(x)); const O = po.arraySync(), B = pb.arraySync(); tf.dispose([x, po, pb]);
    b.forEach((a, k) => { const [cx, cy, s] = B[k]; a.obj = O[k][0]; a.box = [cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2]; a.file = a.path; }); }
  const reader = await tf.loadLayersModel("file://" + path.join(M, "reader/model.json")), quarter = await tf.loadLayersModel("file://" + path.join(M, "quarter/model.json")), pm = await tf.loadLayersModel("file://" + path.join(M, "print/model.json"));
  const gal = JSON.parse(fs.readFileSync(path.join(M, "gallery.json"))); const norm = t => t.div(tf.norm(t, 2, -1, true).add(1e-9)); const out = [];
  for (let i = 0; i < items.length; i += 16) {
    const b = items.slice(i, i + 16);
    const es = await Promise.all(b.map(async a => { const [cx, cy, s] = readerCrop(a, false); return edgeAngle(new Uint8Array(await view(a.file, cx, cy, s, {})), S).angle; }));
    const xq = toTensor(await Promise.all(b.map((a, j) => { const [cx, cy, s] = readerCrop(a, false); return view(a.file, cx, cy, s, { angle: -es[j] }); })));
    const q = quarter.predict(xq).arraySync(); xq.dispose();
    b.forEach((a, j) => { a.rot = -es[j] + 90 * q[j].indexOf(Math.max(...q[j])); });
    const x1 = toTensor(await Promise.all(b.map(a => { const [cx, cy, s] = readerCrop(a, false); return view(a.file, cx, cy, s, {}); })));
    const p = reader.predict(x1); const [I, SHP, MK] = p.map(t => t.arraySync()); tf.dispose([x1, ...p]);
    const x2 = toTensor(await Promise.all(b.map(a => zoomView(a, false, { gray: !!gal.gray })))); const e = norm(pm.predict(x2)); const E = e.arraySync(); tf.dispose([x2, e]);
    b.forEach((a, j) => { const s = Object.entries(printScores(E[j], gal.entries, 20, 3).byMark).sort((u, w) => w[1] - u[1]);
      const m4 = combine(I[j], SHP[j], MK[j]); const rt = IDS[m4.indexOf(Math.max(...m4))];
      out.push({ file: path.basename(a.path), id: a.id, tilt: a.tilt, bg: a.bg, obj: +a.obj.toFixed(3), mark: s[0][0], sim: +s[0][1].toFixed(3), gap: +(s[0][1] - s[1][1]).toFixed(3), second: s[1][0], right: s[0][0] === mk(a.id), reader: rt, readerRight: mk(rt) === mk(a.id), shell: SH[SHP[j].indexOf(Math.max(...SHP[j]))] }); });
  }
  fs.writeFileSync(path.join(DIR, "scores.json"), JSON.stringify(out, null, 1));
  const n = out.length, r = out.filter(o => o.right).length; console.log(`chocoprint top mark right ${r}/${n} (${(100 * r / n).toFixed(0)}%); reader right ${out.filter(o => o.readerRight).length}/${n}`);
  for (const k of ["bg", "tilt"]) { const g = {}; out.forEach(o => { const x = g[o[k]] = g[o[k]] || [0, 0]; x[0] += o.right; x[1]++; }); console.log(k, JSON.stringify(g)); }
})().catch(e => { console.error(e); process.exit(1); });

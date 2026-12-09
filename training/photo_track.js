// The PHOTO TRACK of the scoreboard (9 Dec 2026): every locked scan's saved close-up through a model folder, exactly as
// the phone's single-photo path would read it (edge maths -> which-way-up model -> reader -> chocoprint vs gallery).
// It is the only way to score a NEW model on old scans. Writes results files that `python3 tools/score.py <file>` scores:
//   MODEL=app/model6 NAME=photo-live-v70 node training/photo_track.js
//   -> experiments/contenders/<NAME>/results-live.json     the live single-photo rule (reader and chocoprint agree, or 99% sure)
//      .../results-reader.json, results-chocoprint.json, results-shellfirst.json   each part on its own
//      .../raw.json   every score and the chocoprint vector per scan, for trying decision rules without rerunning the models
// Options: GALLERY=<gallery.json> (default MODEL/gallery.json), READER=, QUARTER=, PRINT= (folder paths to model.json) to swap one
// part; DIGITS=<digit reader model.json> adds its scores to raw.json.
const { fs, path, tf, ROOT, IDS, S, SHELLS, shellOf, mk, toTensor } = require("./lib/common.js");
const { view } = require("./lib/view.js");
const { readerCrop, zoomView } = require("./lib/crops.js");
const { combine, printScores } = require("./lib/evaluate.js");
const { edgeAngle } = require("./align_lib.js");
const M = path.resolve(ROOT, process.env.MODEL || "app/model6"), NAME = process.env.NAME || "photo-" + path.basename(M);
const OUT = path.join(ROOT, "experiments/contenders", NAME);
const pick = (env, rel) => "file://" + (process.env[env] ? path.resolve(ROOT, process.env[env]) : path.join(M, rel));
(async () => {
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, "locked/manifest.json")));
  const items = man.items.filter(i => i.files.closeup).map(i => ({ id: i.id, truth: i.truth, file: path.join(ROOT, i.files.closeup.path), box: [.13, .13, .87, .87] }));
  const reader = await tf.loadLayersModel(pick("READER", "reader/model.json")), quarter = await tf.loadLayersModel(pick("QUARTER", "quarter/model.json")), pm = await tf.loadLayersModel(pick("PRINT", "print/model.json"));
  const digits = process.env.DIGITS ? await tf.loadLayersModel("file://" + path.resolve(ROOT, process.env.DIGITS)) : null;   // optional digit reader (training/train_digits.js): its per-chocolate scores are saved as "pd" in raw.json
  const tensOf = k => k.startsWith("z") || k.length === 1 ? 0 : +k[0], unitsOf = k => k.startsWith("z") ? 10 : +k[k.length - 1];
  const gal = JSON.parse(fs.readFileSync(process.env.GALLERY ? path.resolve(ROOT, process.env.GALLERY) : path.join(M, "gallery.json")));
  const norm = t => t.div(tf.norm(t, 2, -1, true).add(1e-9)), raw = {};
  for (let i = 0; i < items.length; i += 16) {
    const b = items.slice(i, i + 16);
    const es = await Promise.all(b.map(async a => { const [cx, cy, s] = readerCrop(a, false); return edgeAngle(new Uint8Array(await view(a.file, cx, cy, s, {})), S).angle; }));
    const xq = toTensor(await Promise.all(b.map((a, j) => { const [cx, cy, s] = readerCrop(a, false); return view(a.file, cx, cy, s, { angle: -es[j] }); })));
    const q = quarter.predict(xq).arraySync(); xq.dispose();
    b.forEach((a, j) => { a.rot = -es[j] + 90 * q[j].indexOf(Math.max(...q[j])); });
    const x1 = toTensor(await Promise.all(b.map(a => { const [cx, cy, s] = readerCrop(a, false); return view(a.file, cx, cy, s, {}); })));
    const p = reader.predict(x1); const [I, SH, MK] = p.map(t => t.arraySync()); tf.dispose([x1, ...p]);
    const x2 = toTensor(await Promise.all(b.map(a => zoomView(a, false, { gray: !!gal.gray })))); const e = norm(pm.predict(x2)); const E = e.arraySync();
    let D = null; if (digits) { const [t, u] = digits.predict(x2); const T = t.arraySync(), U = u.arraySync(); tf.dispose([t, u]); D = T.map((tt, j) => IDS.map(k => tt[tensOf(k)] * U[j][unitsOf(k)])); }
    tf.dispose([x2, e]);
    b.forEach((a, j) => {
      const m4 = combine(I[j], SH[j], MK[j]), { byMark, perChocolate } = printScores(E[j], gal.entries, 20, 3);
      raw[a.id] = { truth: a.truth, rot: +a.rot.toFixed(1), m4: m4.map(v => +v.toFixed(5)), pp: perChocolate.map(v => +v.toFixed(5)), sh: SH[j].map(v => +v.toFixed(4)), sim: byMark, vec: E[j].map(v => +v.toFixed(4)) };
      if (D) raw[a.id].pd = D[j].map(v => +v.toFixed(5));
    });
    process.stdout.write(`\r${Math.min(i + 16, items.length)}/${items.length}`);
  }
  const top = v => { const o = v.map((x, k) => [x, k]).sort((u, w) => w[0] - u[0]); return { k: IDS[o[0][1]], p: o[0][0], gap: o[0][0] - o[1][0] }; };
  const zk = k => k.startsWith("z") ? "z" : k;
  const rules = {
    live: ["as the phone's single-photo path decides: reader and chocoprint agree, or the two together are 99% sure", r => { const b = r.m4.map((v, k) => v * r.pp[k]), s = b.reduce((u, w) => u + w, 0) || 1, t = top(b.map(v => v / s)); return zk(top(r.m4).k) === zk(top(r.pp).k) || t.p >= .99 ? t.k : null; }],
    reader: ["a. number reading alone: the reader's answer when it is 65% sure and 30 points clear", r => { const t = top(r.m4); return t.p >= .65 && t.gap >= .3 ? t.k : null; }],
    chocoprint: ["b. look matching alone: the chocoprint's answer when it is 65% sure and 30 points clear (the reader's shell only picks which Z)", r => {
      const sh = SHELLS[r.sh.indexOf(Math.max(...r.sh))], pm_ = {}; IDS.forEach((k, n) => { pm_[zk(k)] = r.pp[n]; });   // the three Z share one mark: count it once
      const o = Object.entries(pm_).sort((u, w) => w[1] - u[1]), z = o.reduce((u, w) => u + w[1], 0), p = o[0][1] / z, gap = (o[0][1] - o[1][1]) / z;
      if (!(p >= .65 && gap >= .3)) return null;
      return o[0][0] === "z" ? ({ dark: "zdark", milk: "zmilk", white: "zwhite" })[sh] || null : o[0][0]; }],
    shellfirst: ["c. shell first: the reader's shell decides which chocolates are possible, then the chocoprint among those, 65% sure and 30 points clear", r => {
      const sh = SHELLS[r.sh.indexOf(Math.max(...r.sh))], ok = k => shellOf(k) === sh || (shellOf(k) === "milkwhite" && sh !== "dark");
      const v = r.pp.map((x, n) => ok(IDS[n]) ? x : 0), s = v.reduce((u, w) => u + w, 0); if (!s) return null;
      const t = top(v.map(x => x / s)); return t.p >= .65 && t.gap >= .3 ? t.k : null; }],
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, "raw.json"), JSON.stringify({ ids: IDS, model: path.relative(ROOT, M), rows: raw }));
  for (const [key, [how, f]] of Object.entries(rules)) {
    const results = {}; for (const [id, r] of Object.entries(raw)) results[id] = { said: f(r), ms: null };
    const name = key === "live" ? NAME : `${NAME}-${key}`;
    fs.writeFileSync(path.join(OUT, `results-${key}.json`), JSON.stringify({ name, track: "photo", how: `${how} (${path.relative(ROOT, M)})`, results }));
  }
  console.log(`\nwrote ${path.relative(ROOT, OUT)}/results-*.json and raw.json`);
})().catch(e => { console.error(e); process.exit(1); });

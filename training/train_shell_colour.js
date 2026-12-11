// SHELL COLOUR, number-blind (30 Nov). The reader's "shell" output mostly repeats its own chocolate guess (90-99% of
// frames, docs/HISTORY.md 24 Nov), so it is not a real colour check, and in dim light (test-15) it called the milk
// pieces dark. This is a separate, tiny model that CANNOT read the number: the 224 close-up is blurred hard and shrunk to
// 32 x 32 px, so all it has is the colour of the chocolate against its background. It learns from real photos only
// (training photos, the non-held test scans, the four reference rounds), with only a mild brightness wobble, so real
// changes of light are what it learns from.
//
// Fair test: the 28 chocolates are split into 4 groups of 7; each fold trains on the other 21 chocolates' photos and
// judges the held-back test sessions' close-ups of the left-out 7 (the reference rounds photographed the same pieces
// as test-14/15, so this keeps those pieces out of the model that judges them). Compared with the reader's own shell
// vote over the same scans. Writes experiments/shell-colour/loo.json ({session: {scan n: p(milk)}}) for the replay.
// N°20 (milk and white) is left out, as the scanner already skips its shell check.
// 3D test (11 Dec): RENDERS=<views json> adds RENDERS_PER (default 100) Blender renders per chocolate (RENDER_DIR) to
// every fold's training (renders of every chocolate: they are made from the 3D model, not from photos of the pieces).
// PRACTICE=1 judges each fold on its left-out chocolates' NON-locked test scans (test-8..12; test-12 is the
// low-sun dark-table session) and reference-round photos instead of the locked set, and writes practice.json with one 0/1 per picture.
// Usage: PATH="$HOME/.local/node20/bin:$PATH" node training/train_shell_colour.js     LIGHT=0.15 (wobble) EPOCHS=25 FOLDS=4 (0 = train on all, save)
const { fs, path, tf, at, IDS, shellOf, rnd, between, shuffle } = require("./lib/common.js");
const sharp = require("sharp");
const { view } = require("./lib/view.js");
const { readerCrop } = require("./lib/crops.js");
const { loadData, sessions } = require("./lib/data.js");
const OUT = path.resolve(process.env.OUT || at("experiments/shell-colour")), EPOCHS = +(process.env.EPOCHS || 40), FOLDS = +(process.env.FOLDS ?? 4);
const LIGHT = +(process.env.LIGHT ?? .15), N = +(process.env.PX || 32), BLUR = +(process.env.BLUR || 6);
const CL = ["dark", "milk", "white"], cl = k => CL.indexOf(shellOf(k));
const HELD = sessions().heldBack, PRACTICE = process.env.PRACTICE === "1";
const RENDER_DIR = path.resolve(process.env.RENDER_DIR || at("experiments/render3d/train")), RENDERS_PER = +(process.env.RENDERS_PER || 100);

// every real picture with a known shell
const items = [];
const d = loadData({ synth: false, tests: true, quiet: true });
for (const a of d.train) if (IDS.includes(a.cls) && a.cls !== "20" && Array.isArray(a.box) && !a.test) items.push({ ...a, src: "photos" });
const seen = new Set();
for (const a of d.seenScans) if (a.cls !== "20" && !seen.has(a.file)) { seen.add(a.file); items.push({ file: a.file, cls: a.cls, whole: true, src: a.test }); }
for (const r of fs.readdirSync(at("reference"))) {
  const dir = at(`reference/${r}/closeup`); if (!fs.existsSync(dir)) continue;
  for (const c of fs.readdirSync(dir)) if (IDS.includes(c) && c !== "20") for (const f of fs.readdirSync(path.join(dir, c))) items.push({ file: path.join(dir, c, f), cls: c, whole: true, src: "ref " + r });
}
// 3D renders: the first RENDERS_PER of each chocolate in the views file (views are already in random order)
const renders = [];
if (process.env.RENDERS) { const cnt = {}; for (const v of JSON.parse(fs.readFileSync(path.resolve(process.env.RENDERS)))) {
  if (v.id === "20" || !IDS.includes(v.id) || (cnt[v.id] = (cnt[v.id] || 0) + 1) > RENDERS_PER) continue;
  const f = path.join(RENDER_DIR, v.file); if (fs.existsSync(f)) renders.push({ file: f, cls: v.id, whole: true, src: "render" }); } }
const held = [];
if (!PRACTICE) for (const s of HELD) for (const e of JSON.parse(fs.readFileSync(at(`tests/${s}/test-log.json`)))) {
  if (!e.truth || !IDS.includes(e.truth) || e.truth === "20" || !e.trace) continue;
  const f = at(`tests/${s}/closeup/${e.truth}/scan${e.n}.jpg`); if (!fs.existsSync(f)) continue;
  const v = {}; for (const fr of e.trace) if (fr.shell) v[fr.shell] = (v[fr.shell] || 0) + 1;
  const vote = Object.keys(v).sort((a, b) => v[b] - v[a])[0];
  held.push({ file: f, cls: e.truth, whole: true, sess: s, n: e.n, readerVote: vote });
}

// the blurred, shrunk picture (cached): the number is gone, the colours and the background stay
async function small(a) {
  const buf = a.whole ? await sharp(a.file).resize(224, 224).removeAlpha().raw().toBuffer() : await (() => { const [cx, cy, s] = readerCrop(a, false); return view(a.file, cx, cy, s, {}); })();
  return sharp(buf, { raw: { width: 224, height: 224, channels: 3 } }).blur(BLUR).resize(N, N).raw().toBuffer();
}
async function prep(list) { for (let i = 0; i < list.length; i += 32) await Promise.all(list.slice(i, i + 32).map(async a => { a.px = await small(a); })); }
const tensor = (list, aug) => tf.tidy(() => {
  let x = tf.stack(list.map(a => tf.tensor3d(new Uint8Array(a.px), [N, N, 3]))).toFloat().div(255);
  if (aug) {
    x = x.mul(tf.tensor1d(list.map(() => between(1 - LIGHT, 1 + LIGHT))).reshape([-1, 1, 1, 1])).clipByValue(0, 1);
    const k = Math.floor(rnd() * 4); for (let i = 0; i < k; i++) x = x.transpose([0, 2, 1, 3]).reverse(2);   // quarter turns
    if (rnd() < .5) x = x.reverse(2);
  }
  return x;
});
function model() {
  const m = tf.sequential();
  m.add(tf.layers.conv2d({ inputShape: [N, N, 3], filters: 16, kernelSize: 3, padding: "same", activation: "relu" }));
  m.add(tf.layers.batchNormalization({ momentum: .9 })); m.add(tf.layers.maxPooling2d({ poolSize: 2 }));
  m.add(tf.layers.conv2d({ filters: 32, kernelSize: 3, padding: "same", activation: "relu" }));
  m.add(tf.layers.batchNormalization({ momentum: .9 })); m.add(tf.layers.maxPooling2d({ poolSize: 2 }));
  m.add(tf.layers.conv2d({ filters: 48, kernelSize: 3, padding: "same", activation: "relu" }));
  m.add(tf.layers.batchNormalization({ momentum: .9 }));
  m.add(tf.layers.globalAveragePooling2d({})); m.add(tf.layers.dropout({ rate: .3 }));
  m.add(tf.layers.dense({ units: 3, activation: "softmax" }));
  m.compile({ optimizer: tf.train.adam(2e-3), loss: "categoricalCrossentropy" });
  return m;
}
async function trainOn(list, label) {
  const m = model(), cnt = CL.map((_, i) => list.filter(a => cl(a.cls) === i).length), w = cnt.map(c => list.length / (3 * Math.max(1, c)));
  for (let ep = 0; ep < EPOCHS; ep++) {
    const order = shuffle(list.slice()); let loss = 0, n = 0;
    for (let i = 0; i < order.length; i += 64) {
      const b = order.slice(i, i + 64), x = tensor(b, true), y = tf.oneHot(tf.tensor1d(b.map(a => cl(a.cls)), "int32"), 3).toFloat();
      const h = await m.fit(x, y, { classWeight: { 0: w[0], 1: w[1], 2: w[2] }, batchSize: 64, epochs: 1, verbose: 0 }); loss += h.history.loss[0]; n++; tf.dispose([x, y]);
    }
    if ((ep + 1) % 10 === 0) console.log(`${label}round ${ep + 1}/${EPOCHS}: loss ${(loss / n).toFixed(3)}`);
  }
  return m;
}
const predict = (m, list) => { const x = tensor(list, false), p = m.predict(x).arraySync(); x.dispose(); return p; };

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await prep(items); await prep(held); await prep(renders);
  const by = {}; for (const a of items) by[a.src.split(" ")[0]] = (by[a.src.split(" ")[0]] || 0) + 1;
  console.log(`colour model: ${items.length} real pictures to learn from (${Object.entries(by).map(([k, v]) => `${k} ${v}`).join(", ")}); ${held.length} held-back close-ups to judge; ${renders.length} 3D renders added to training; ${PRACTICE ? "PRACTICE: judged on left-out chocolates' non-locked test scans" : ""}; light wobble ±${LIGHT}, blur ${BLUR}, ${N} px`);
  if (!FOLDS) { const m = await trainOn([...items, ...renders], ""); await m.save("file://" + path.join(OUT, "model")); console.log("saved", path.join(OUT, "model")); return; }
  const order = shuffle(IDS.filter(k => k !== "20")), groups = [...Array(FOLDS)].map((_, g) => order.filter((_, i) => i % FOLDS === g));
  for (let g = 0; g < FOLDS; g++) {
    const out = new Set(groups[g]);
    const m = await trainOn([...items.filter(a => !out.has(a.cls)), ...renders], `  fold ${g + 1}: `);
    if (PRACTICE) { const h = items.filter(a => out.has(a.cls) && /^(test-|ref )/.test(a.src)), p = predict(m, h); h.forEach((a, i) => a.p = p[i]); m.dispose(); continue; }
    const h = held.filter(a => out.has(a.cls)), p = predict(m, h);
    h.forEach((a, i) => a.p = p[i]); m.dispose();
  }
  if (PRACTICE) {   // one 0/1 per non-locked test scan, in a fixed order, for the paired comparison
    const h = items.filter(a => a.p).sort((u, w) => u.file < w.file ? -1 : 1), ok = a => a.p.indexOf(Math.max(...a.p)) === cl(a.cls);
    const bySess = {}; for (const a of h) { const t = bySess[a.src.split(" ")[0]] = bySess[a.src.split(" ")[0]] || [0, 0]; t[0] += ok(a); t[1]++; }
    console.log(`practice (non-locked test scans, each judged by a fold that never saw its chocolate): ${h.filter(ok).length}/${h.length} right`);
    for (const [k, v] of Object.entries(bySess)) console.log(`  ${k.padEnd(8)} ${v[0]}/${v[1]}`);
    const milk = h.filter(a => shellOf(a.cls) === "milk"); console.log(`  milk pieces ${milk.filter(ok).length}/${milk.length}`);
    fs.writeFileSync(path.join(OUT, "practice.json"), JSON.stringify({ renders: renders.length, right: h.filter(ok).length, n: h.length, bySess, files: h.map(a => path.relative(at("."), a.file)), each: h.map(a => ok(a) ? 1 : 0) }));
    return;
  }
  // results
  const loo = {};
  console.log(`\nsession   colour right   reader's scan vote right   (milk pieces: colour / reader)   colour wrong on`);
  for (const s of HELD) {
    const h = held.filter(a => a.sess === s); if (!h.length) continue;
    const ok = a => a.p.indexOf(Math.max(...a.p)) === cl(a.cls), rok = a => a.readerVote === shellOf(a.cls);
    const milk = h.filter(a => shellOf(a.cls) === "milk");
    console.log(`${s.padEnd(9)} ${String(h.filter(ok).length).padStart(4)}/${h.length}        ${String(h.filter(rok).length).padStart(4)}/${h.length}                    ${milk.filter(ok).length}/${milk.length} / ${milk.filter(rok).length}/${milk.length}          ${h.filter(a => !ok(a)).map(a => a.cls).join(" ")}`);
    loo[s] = {}; for (const a of h) loo[s][String(a.n)] = +a.p[1].toFixed(4);
  }
  const all = held, ok = a => a.p.indexOf(Math.max(...a.p)) === cl(a.cls);
  console.log(`all       ${all.filter(ok).length}/${all.length}        ${all.filter(a => a.readerVote === shellOf(a.cls)).length}/${all.length}`);
  for (const th of [.8, .9, .95]) {
    const sure = all.filter(a => Math.max(...a.p) >= th);
    console.log(`sure at ${th}: ${sure.length}/${all.length} close-ups, right on ${sure.filter(ok).length}`);
  }
  fs.writeFileSync(path.join(OUT, "loo.json"), JSON.stringify(loo));
  fs.writeFileSync(path.join(OUT, "held.json"), JSON.stringify(held.map(a => ({ sess: a.sess, n: a.n, cls: a.cls, p: a.p.map(v => +v.toFixed(4)), reader: a.readerVote }))));
  console.log("wrote", path.join(OUT, "loo.json"));
})().catch(e => { console.error(e); process.exit(1); });

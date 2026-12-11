// WHICH WAY UP on real photos, step 2 (30 Nov): retrain the which-way-up model on REAL chocolates, starting from the
// one in the app (trained on drawings only). Labels come from step 1 (quarter_real_labels.js): each chocolate's q_c
// (the turn that stands its number up with the slope at the top) plus the known turn of the turned reference rounds.
// Every picture is also turned a quarter at a time in software (label moves with it), and some generated pictures stay
// in so it keeps what it knew. Light is wobbled only mildly.
//
// Fair test: 2 folds by chocolate (14 / 14). Each fold never sees ANY photo of its left-out chocolates and is judged on
// (A) their turned reference photos, really turned on the table, and (B) the held-back test sessions' close-ups turned
// four ways in software - beside the app's current model on exactly the same pictures. N°0, N°8 and the Z chocolates
// read the same upside down, so they are scored as right when either way up is right (q mod 2).
// Usage: PATH="$HOME/.local/node20/bin:$PATH" node training/train_quarter_real.js   FOLDS=2 (0 = train on all, save to OUT/model) EPOCHS=5
// 3D test (11 Dec): INIT=<model folder> to start from (default the app's; the fair fold test now needs the drawings-only
// model, as the app's has seen every real photo); RENDERS=<views json> adds Blender renders (RENDER_DIR, RENDERS_PER_EPOCH
// 1500), turned exactly as rendered; NOHELD=1 skips judging the held-back (locked) close-ups.
const { fs, path, tf, CONFIG, at, IDS, rnd, between, shuffle, toTensor } = require("./lib/common.js");
const { view, jitter } = require("./lib/view.js");
const { readerCrop } = require("./lib/crops.js");
const { loadData, sessions } = require("./lib/data.js");
const { edgeAngle } = require("./align_lib.js");
const S = CONFIG.inputSize;
const OUT = path.resolve(process.env.OUT || at("experiments/quarter-real")), EPOCHS = +(process.env.EPOCHS || 5), FOLDS = +(process.env.FOLDS ?? 2), BATCH = 32;
const SYNTH_PER_EPOCH = +(process.env.SYNTH || 1500), LR = +(process.env.LR || 1e-4);
const SYM = new Set(["0", "8", "zdark", "zmilk", "zwhite"]);
const WAY = { "slope-towards": 2, "slope-right": 3, "slope-left": 1, away: 0 };
const LAB = at("experiments/quarter-real"), L = JSON.parse(fs.readFileSync(path.join(LAB, "sims.json"))), QC = JSON.parse(fs.readFileSync(path.join(LAB, "qc.json")));
// Z white: its turned-round votes were weak and split (towards 3, left 2, right 0) and BOTH models scored 0/96 against
// q_c 3 in the 30 Nov folds, i.e. the label was wrong, not the models; the Z mark reads the same at 0 and 180 like the
// other Z chocolates (q_c 0), so it gets 0. (30 Nov fold run used 3: zwhite 0/96 in its table is this label.)
QC.zwhite.q = 0;
const HELD = sessions().heldBack, NOHELD = process.env.NOHELD === "1";
const INIT = path.resolve(process.env.INIT || at("app/model6/quarter"));
const RENDER_DIR = path.resolve(process.env.RENDER_DIR || at("experiments/render3d/train")), RENDERS_PER_EPOCH = +(process.env.RENDERS_PER_EPOCH || 1500);
const renders = process.env.RENDERS ? JSON.parse(fs.readFileSync(path.resolve(process.env.RENDERS))).map(v => ({ file: path.join(RENDER_DIR, v.file), cls: v.id, rot: v.rot, kind: "render" })).filter(a => fs.existsSync(a.file)) : [];

// real close-ups (reference rounds, non-held test scans) with their label; held-back close-ups kept apart for judging
const real = [], held = [];
for (const a of L) {
  const it = { file: a.file, cls: a.cls, ea: a.ea, q: (QC[a.cls].q + WAY[a.way]) % 4, whole: true, kind: a.set.startsWith("ref") ? (a.way === "away" ? "ref-away" : "turned") : "scan" };
  if (HELD.includes(a.set)) held.push({ ...it, sess: a.set }); else real.push(it);
}
// training photos (slope away as always placed): the reader's crop, label q_c
const photos = loadData({ synth: false, tests: false, quiet: true }).train.filter(a => IDS.includes(a.cls) && Array.isArray(a.box) && !a.test).map(a => ({ ...a, q: QC[a.cls].q, kind: "photo" }));
// generated pictures from the designs (exact angle known), as train_quarter.js
const SYN = at(CONFIG.synth), sb = JSON.parse(fs.readFileSync(path.join(SYN, "boxes.json"))), angles = {};
for (const f of fs.readdirSync(SYN)) if (/^angles_/.test(f)) Object.assign(angles, JSON.parse(fs.readFileSync(path.join(SYN, f))));
const synth = Object.keys(angles).filter(r => sb[r]).map(r => ({ file: path.join(SYN, r), box: sb[r], ang: angles[r], cls: r.split("/")[0], kind: "synth" }));
const wrap90 = a => { let w = ((a % 90) + 90) % 90; return w > 45 ? w - 90 : w; };

async function photoEdge(list) {   // edge angle of each training photo's reader crop, once
  for (let i = 0; i < list.length; i += 16) await Promise.all(list.slice(i, i + 16).map(async a => { const [cx, cy, s] = readerCrop(a, false); a.ea = edgeAngle(new Uint8Array(await view(a.file, cx, cy, s, {})), S).angle; }));
}
// one training picture: squared up, then turned k quarters anticlockwise (label q + k), mild light
function sample(a) {
  const k = Math.floor(rnd() * 4);
  if (a.kind === "render") {   // the chocolate fills the middle 65% of a render; view angle = rot stands its number up
    const o = { angle: a.rot - 90 * k + between(-8, 8) || .1, light: between(.8, 1.2), sat: between(.85, 1.15), ...(rnd() < .25 ? { blur: between(.3, 1.1) } : {}) };
    return { buf: view(a.file, .5 + between(-.04, .04), .5 + between(-.04, .04), .65 * between(1.15, 1.6), o), y: k };
  }
  if (a.kind === "synth") {
    const q0 = ((Math.round(a.ang / 90) % 4) + 4) % 4, j = jitter(false); j.angle = wrap90(a.ang) - 90 * k + between(-8, 8);
    const [x0, y0, x1, y1] = a.box, side = Math.max(x1 - x0, y1 - y0);
    return { buf: view(a.file, (x0 + x1) / 2 + between(-.1, .1) * side, (y0 + y1) / 2 + between(-.1, .1) * side, side * between(1.15, 1.6), j), y: (q0 + k) % 4 };
  }
  const o = { angle: -a.ea - 90 * k + between(-8, 8) || .1, light: between(.8, 1.2), sat: between(.85, 1.15), ...(rnd() < .25 ? { blur: between(.3, 1.1) } : {}) };
  if (a.whole) return { buf: view(a.file, .5 + between(-.04, .04), .5 + between(-.04, .04), between(.9, 1.08), o), y: (a.q + k) % 4 };
  const [cx, cy, s] = readerCrop(a, true); return { buf: view(a.file, cx, cy, s, o), y: (a.q + k) % 4 };
}
// judging: squared up, turned k quarters anticlockwise, exactly like the scanner's steps
async function judge(m, list) {
  let ok = 0, n = 0; const per = {}, each = [];
  for (let k = 0; k < 4; k++) for (let i = 0; i < list.length; i += 16) {
    const b = list.slice(i, i + 16);
    const x = toTensor(await Promise.all(b.map(a => view(a.file, .5, .5, 1, { angle: -a.ea - 90 * k || .1 }))));
    const p = m.predict(x).arraySync(); x.dispose();
    b.forEach((a, j) => {
      const q = p[j].indexOf(Math.max(...p[j])), want = (a.q + k) % 4, right = SYM.has(a.cls) ? q % 2 === want % 2 : q === want;
      ok += right; n++; each.push(right ? 1 : 0); per[a.cls] = per[a.cls] || [0, 0]; per[a.cls][0] += right; per[a.cls][1]++;
    });
  }
  return { ok, n, per, each };
}
const pc = r => `${r.ok}/${r.n} (${(100 * r.ok / Math.max(1, r.n)).toFixed(1)}%)`;
const weak = r => Object.entries(r.per).filter(([, v]) => v[0] < v[1]).sort((u, w) => u[1][0] / u[1][1] - w[1][0] / w[1][1]).slice(0, 8).map(([c, v]) => `${c} ${v[0]}/${v[1]}`).join(", ");

async function trainOn(set, label) {
  const m = await tf.loadLayersModel("file://" + path.join(INIT, "model.json"));
  const xent = (p, y) => tf.neg(tf.sum(tf.mul(y, tf.log(tf.clipByValue(p, 1e-7, 1))), 1)).mean();
  for (let ep = 0; ep < EPOCHS; ep++) {
    const opt = tf.train.adam(LR * (1 - ep / EPOCHS) + 1e-5);
    const order = shuffle([...set, ...shuffle(synth.slice()).slice(0, SYNTH_PER_EPOCH), ...shuffle(renders.slice()).slice(0, RENDERS_PER_EPOCH)]); let sum = 0, n = 0; const t0 = Date.now();
    for (let i = 0; i < order.length; i += BATCH) {
      const ss = order.slice(i, i + BATCH).map(sample);
      const x = toTensor(await Promise.all(ss.map(s => s.buf))), y = tf.oneHot(ss.map(s => s.y), 4).toFloat();
      const cost = opt.minimize(() => xent(m.apply(x, { training: false }), y), true); sum += cost.dataSync()[0]; n++; tf.dispose([x, y, cost]);
    }
    opt.dispose();
    console.log(`${label}round ${ep + 1}/${EPOCHS}: loss ${(sum / n).toFixed(3)} (${Math.round((Date.now() - t0) / 1000)} s)`);
  }
  return m;
}

(async () => {
  await photoEdge(photos);
  const trainAll = [...real, ...photos];
  console.log(`which way up on real photos: ${real.length} real close-ups (${["turned", "ref-away", "scan"].map(k => `${k} ${real.filter(a => a.kind === k).length}`).join(", ")}), ${photos.length} training photos, ${SYNTH_PER_EPOCH} of ${synth.length} generated per round; ${renders.length ? `${Math.min(RENDERS_PER_EPOCH, renders.length)} of ${renders.length} 3D renders per round; ` : ""}start ${path.relative(at("."), INIT)}; ${NOHELD ? "held-back close-ups NOT judged" : `${held.length} held-back close-ups to judge`} close-ups to judge`);
  if (!FOLDS) { const m = await trainOn(trainAll, ""); fs.mkdirSync(path.join(OUT, "model"), { recursive: true }); await m.save("file://" + path.join(OUT, "model")); console.log("saved", path.join(OUT, "model")); return; }
  const old = await tf.loadLayersModel("file://" + path.join(INIT, "model.json"));
  const order = shuffle(IDS.slice()), groups = [...Array(FOLDS)].map((_, g) => order.filter((_, i) => i % FOLDS === g));
  const tot = { oldA: { ok: 0, n: 0, per: {} }, newA: { ok: 0, n: 0, per: {} }, oldB: { ok: 0, n: 0, per: {} }, newB: { ok: 0, n: 0, per: {} } }, eachA = [];
  const sessTot = {};
  const add = (t, r) => { t.ok += r.ok; t.n += r.n; for (const [c, v] of Object.entries(r.per)) { t.per[c] = t.per[c] || [0, 0]; t.per[c][0] += v[0]; t.per[c][1] += v[1]; } };
  for (let g = 0; g < FOLDS; g++) {
    const out = new Set(groups[g]);
    console.log(`\nfold ${g + 1}/${FOLDS}: left out ${groups[g].join(", ")}`);
    const m = await trainOn(trainAll.filter(a => !out.has(a.cls)), "  ");
    const A = real.filter(a => out.has(a.cls) && a.kind === "turned"), B = held.filter(a => out.has(a.cls));
    const none = { ok: 0, n: 0, per: {}, each: [] };
    const r = { oldA: await judge(old, A), newA: await judge(m, A), oldB: NOHELD ? none : await judge(old, B), newB: NOHELD ? none : await judge(m, B) };
    eachA.push(...r.newA.each);
    for (const k in r) add(tot[k], r[k]);
    if (!NOHELD) for (const s of HELD) { const Bs = B.filter(a => a.sess === s); if (!Bs.length) continue; const o = await judge(old, Bs), nw = await judge(m, Bs); sessTot[s] = sessTot[s] || { o: { ok: 0, n: 0, per: {} }, w: { ok: 0, n: 0, per: {} } }; add(sessTot[s].o, o); add(sessTot[s].w, nw); }
    console.log(`  (A) turned on the table: app's model ${pc(r.oldA)}  new ${pc(r.newA)}`);
    console.log(`  (B) held-back close-ups x4: app's model ${pc(r.oldB)}  new ${pc(r.newB)}`);
    m.dispose();
  }
  console.log(`\n=== both folds (every chocolate judged by a model that never saw a photo of it) ===`);
  console.log(`(A) really turned on the table (25 + 30 Nov):     app's model ${pc(tot.oldA)}   new ${pc(tot.newA)}`);
  console.log(`      weakest, app's: ${weak(tot.oldA)}\n      weakest, new:   ${weak(tot.newA)}`);
  console.log(`(B) held-back close-ups turned four ways:         app's model ${pc(tot.oldB)}   new ${pc(tot.newB)}`);
  console.log(`      weakest, app's: ${weak(tot.oldB)}\n      weakest, new:   ${weak(tot.newB)}`);
  for (const [s, v] of Object.entries(sessTot)) console.log(`   ${s.padEnd(8)} app's ${pc(v.o)}   new ${pc(v.w)}`);
  for (const c of ["6", "9", "17", "19", "13", "22", "24", "10"]) console.log(`   N°${c}: turned A app's ${(tot.oldA.per[c] || [0, 0]).join("/")} new ${(tot.newA.per[c] || [0, 0]).join("/")} | held B app's ${(tot.oldB.per[c] || [0, 0]).join("/")} new ${(tot.newB.per[c] || [0, 0]).join("/")}`);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, "folds.json"), JSON.stringify({ when: new Date().toISOString(), EPOCHS, LR, SYNTH_PER_EPOCH, INIT: path.relative(at("."), INIT), renders: renders.length, RENDERS_PER_EPOCH, groups, tot: Object.fromEntries(Object.entries(tot).map(([k, v]) => [k, { ok: v.ok, n: v.n, per: v.per }])), eachA, sessTot }));
})().catch(e => { console.error(e); process.exit(1); });

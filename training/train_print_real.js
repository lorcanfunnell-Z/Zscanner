// CHOCOPRINT fine-tuned on real phone close-ups whose way up is KNOWN (9 Dec 2026, contender "print-real").
// Why: on the locked close-ups the chocoprint names the right chocolate about 81% of the time whichever way the gallery
// or the rotation is arranged (training/rot4_probe.js: 86% even with a perfect rotation) - the model itself is the
// limit. It was trained on the 20 Oct recordings (rotation guessed by the old which-way-up model) and generated images;
// the four reference rounds (1,120 close-ups taken through the scanner's own camera path, each laid a known way round)
// were never used to train it.
// Starts from the live model (app/model6/print) and keeps its recipe: ArcFace, black and white, lookalike pairs + mining.
//   OUT=experiments/contenders/print-real/all node training/train_print_real.js
//   HOLD_FRESH=13,22,... : these chocolates' FRESH (third batch, 25 and 30 Nov) reference photos are kept out, so a fold
//                          model can be judged on test-14/15 pieces it never saw (the fair two-half test)
// Never reads a locked session: non-held test scans only (training/sessions.json), as every trainer.
const { fs, path, tf, ROOT, MKS, mk, rnd, shuffle, toTensor } = require("./lib/common.js");
const { zoomView } = require("./lib/crops.js");
const { loadData, attachRotations } = require("./lib/data.js");
const OUT = path.resolve(ROOT, process.env.OUT || "experiments/contenders/print-real/all"), EPOCHS = +(process.env.EPOCHS || 4), STEPS = +(process.env.STEPS || 150), LR = +(process.env.LR || 1e-4), EMB = 128;
// RENDERS=<views json> (+ RENDER_DIR, RENDER_SHARE, default 0.25): 3D renders of the chocolate (experiments/render3d, 10 Dec)
// as a fourth source, taken from the generated images' share; each view's "rot" turns it number-up.
const RENDERS = process.env.RENDERS ? path.resolve(ROOT, process.env.RENDERS) : "", RENDER_DIR = path.resolve(ROOT, process.env.RENDER_DIR || "experiments/render3d/train"), RENDER_SHARE = +(process.env.RENDER_SHARE || .25);
const HOLD_FRESH = new Set((process.env.HOLD_FRESH || "").split(",").filter(Boolean));
// For tools/overnight.py: INIT=<folder with model.json> starts from another round's model instead of the live one;
// DEV_WAY=slope-right keeps the fresh photos laid that way out of training (training/dev_score.js asks them as practice
// questions); EXTRA_PAIRS=<file of [[a, b, weight], ...]> adds lookalike pairs to push apart (the practice set's confusions).
const INIT = path.resolve(ROOT, process.env.INIT || "app/model6/print"), DEV_WAY = process.env.DEV_WAY || "";
const LAB = path.join(ROOT, "experiments/quarter-real"), WAY = { "slope-towards": 2, "slope-right": 3, "slope-left": 1, away: 0 };
const ZV = { gray: true, harsh: true, tilt: 0 };
const GROUPS = [["16", "18", "19", "21", "12"], ["6", "9", "5", "3", "8"], ["14", "20", "24", "22", "4", "2"], ["15", "13", "23", "17", "10", "1", "7", "11"], ["z", "0"]];
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const locked = new Set(Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT, "locked/manifest.json"))).sessions));
  const { train } = loadData({ synth: true, tests: true });
  if (train.some(a => a.test && locked.has(a.test))) throw new Error("a locked session is in the training list");
  await attachRotations(train, process.env.QUARTER);   // ROT_CACHE decides which which-way-up model's answers are used
  const L = JSON.parse(fs.readFileSync(path.join(LAB, "sims.json"))), QC = JSON.parse(fs.readFileSync(path.join(LAB, "qc.json"))); QC.zwhite.q = 0;
  const refs = L.filter(a => /^ref /.test(a.set) && a.way in WAY).map(a => ({ file: a.file, cls: a.cls, box: [.13, .13, .87, .87], cam: true, ref: true, fresh: /2026-11-(25|30)/.test(a.set), way: a.way, rot: -a.ea + 90 * ((QC[a.cls].q + WAY[a.way]) % 4) }))
    .filter(a => !(a.fresh && HOLD_FRESH.has(a.cls))).filter(a => !(DEV_WAY && a.fresh && a.way === DEV_WAY));
  const pool = {}; for (const m of MKS) pool[m] = { ref: [], real: [], syn: [], rend: [] };
  for (const a of train) if (a.cls !== "none" && Array.isArray(a.box)) pool[mk(a.cls)][a.synth ? "syn" : "real"].push(a);
  for (const a of refs) pool[mk(a.cls)].ref.push(a);
  if (RENDERS) for (const v of JSON.parse(fs.readFileSync(RENDERS))) { const f = path.join(RENDER_DIR, v.file); if (fs.existsSync(f)) pool[mk(v.id)].rend.push({ file: f, cls: v.id, box: [.175, .175, .825, .825], rot: v.rot, rend: true }); }
  console.log("training prints (reference rounds / other real / generated):", MKS.map(m => `${m}:${pool[m].ref.length}/${pool[m].real.length}/${pool[m].syn.length}${RENDERS ? "/" + pool[m].rend.length : ""}`).join(" ") + (RENDERS ? `  (last: 3D renders, ${RENDER_SHARE} of picks)` : ""));
  console.log(`fresh reference photos kept out for: ${[...HOLD_FRESH].join(", ") || "none"}`);
  const pick = m => { const p = pool[m], r = rnd(); if (p.rend.length && rnd() < RENDER_SHARE) return p.rend[Math.floor(rnd() * p.rend.length)]; const src = r < .45 && p.ref.length ? p.ref : r < .75 && p.real.length ? p.real : p.syn.length ? p.syn : p.real.length ? p.real : p.ref; return src[Math.floor(rnd() * src.length)]; };
  const HARDP = JSON.parse(fs.readFileSync(path.join(ROOT, "training", "hard-pairs.json"))).map(([a, b, w]) => [mk(a), mk(b), w])
    .concat(process.env.EXTRA_PAIRS && fs.existsSync(path.resolve(ROOT, process.env.EXTRA_PAIRS)) ? JSON.parse(fs.readFileSync(path.resolve(ROOT, process.env.EXTRA_PAIRS))).map(([a, b, w]) => [mk(a), mk(b), w]) : []);
  let mined = [];
  const pickPair = () => { const all = HARDP.concat(mined), tot = all.reduce((s, h) => s + h[2], 0); let r = rnd() * tot; for (const h of all) { r -= h[2]; if (r <= 0) return h; } return all[0]; };
  function sampleBatch(P = 8, K = 4) {
    const cls = new Set();
    while (cls.size < P / 2 + 1) { const [a, b] = pickPair(); cls.add(a); cls.add(b); }
    while (cls.size < P) {
      if (rnd() < .5) { const g = GROUPS[Math.floor(rnd() * GROUPS.length)]; for (const c of shuffle(g.slice()).slice(0, 3)) if (cls.size < P) cls.add(c); }
      else cls.add(MKS[Math.floor(rnd() * MKS.length)]);
    }
    const out = []; for (const c of [...cls].slice(0, P + 1)) for (let k = 0; k < K; k++) out.push(pick(c)); return out;
  }
  const model = await tf.loadLayersModel("file://" + path.join(INIT, "model.json"));
  model.layers.forEach(l => l.trainable = true);
  const norm = t => t.div(tf.norm(t, 2, -1, true).add(1e-9));
  const embed = async list => { const out = []; for (let i = 0; i < list.length; i += 32) { const x = toTensor(await Promise.all(list.slice(i, i + 32).map(a => zoomView(a, false, ZV)))); const p = norm(model.predict(x)); out.push(...p.arraySync()); tf.dispose([x, p]); } return out; };
  // the ArcFace class directions start at each mark's average print under the live model (they are not stored with it)
  const cents = [];
  for (const m of MKS) { const l = shuffle([...pool[m].ref, ...pool[m].real].slice()).slice(0, 16); const E = await embed(l.length ? l : pool[m].syn.slice(0, 16)); const c = E[0].map((_, k) => E.reduce((s, v) => s + v[k], 0) / E.length), n = Math.hypot(...c); cents.push(c.map(v => v / n)); }
  const W = tf.variable(tf.tensor2d(cents).transpose(), true, "arc_w");
  const S_ = 30, M_ = 0.35;
  const arcLoss = (emb, labels) => {
    const en = norm(emb), wn = W.div(tf.norm(W, 2, 0, true).add(1e-9));
    const cos = tf.clipByValue(tf.matMul(en, wn), -1 + 1e-6, 1 - 1e-6), oh = tf.oneHot(labels, MKS.length).toFloat();
    const logits = oh.mul(tf.cos(tf.acos(cos).add(M_))).add(tf.scalar(1).sub(oh).mul(cos)).mul(S_);
    return tf.losses.softmaxCrossEntropy(oh, logits);
  };
  for (let ep = 0; ep < EPOCHS; ep++) {
    const opt = tf.train.adam(LR * (1 - ep / EPOCHS) + 2e-5); let sum = 0; const t0 = Date.now();
    for (let s = 0; s < STEPS; s++) {
      const b = sampleBatch();
      const x = toTensor(await Promise.all(b.map(a => zoomView(a, true, ZV)))), y = tf.tensor1d(b.map(a => MKS.indexOf(mk(a.cls))), "int32");
      const cost = opt.minimize(() => arcLoss(model.apply(x, { training: false }), y), true);
      sum += cost.dataSync()[0]; tf.dispose([x, y, cost]);
    }
    opt.dispose();
    console.log(`round ${ep + 1}/${EPOCHS}: loss ${(sum / STEPS).toFixed(3)} (${Math.round((Date.now() - t0) / 1000)}s)`);
    const cent = {};
    for (const m of MKS) { const l = [...pool[m].ref, ...pool[m].real]; const sm = shuffle((l.length ? l : pool[m].syn).slice()).slice(0, 6); const E = await embed(sm); const c = E[0].map((_, k) => E.reduce((s, v) => s + v[k], 0) / E.length), n = Math.hypot(...c); cent[m] = c.map(v => v / n); }
    const sims = []; for (let i = 0; i < MKS.length; i++) for (let j = i + 1; j < MKS.length; j++) sims.push([MKS[i], MKS[j], cent[MKS[i]].reduce((s, v, k) => s + v * cent[MKS[j]][k], 0)]);
    sims.sort((a, b) => b[2] - a[2]); mined = sims.slice(0, 12).map(([a, b, v]) => [a, b, 3 * Math.max(0.1, v)]);
    console.log("  closest prints now:", sims.slice(0, 6).map(([a, b, v]) => `${a}/${b} ${v.toFixed(2)}`).join(", "));
    await model.save("file://" + path.join(OUT, "print"));
  }
  console.log("saved", path.relative(ROOT, path.join(OUT, "print")));
})().catch(e => { console.error(e); process.exit(1); });

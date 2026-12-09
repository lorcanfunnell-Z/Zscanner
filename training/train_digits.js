// DIGIT READER (9 Dec 2026, contender "a. number reading"): reads the number the way a person does - the tens digit
// (none, 1 or 2) and the units digit (0-9, or the Z logo) - from the same straightened, zoomed, black-and-white crop the
// chocoprint sees. Nothing in the scanner did this: the "reader" names one of 28 chocolates from the loose, unturned
// close-up. Reading digits means every digit is learnt from several chocolates (the 1 of 1, 10-19 and 21), and the
// rules come free: a two-digit number cannot be 0-9 or a Z.
//   OUT=experiments/contenders/digits/fair node training/train_digits.js
//   FRESH=0 (default): none of the fresh third-batch reference photos (25, 30 Nov) is used, so test-13/14/15 pieces are
//   never seen and the locked set is a fair test of it. FRESH=1: use everything (the version to ship if it wins).
const { fs, path, tf, ROOT, MKS, mk, rnd, shuffle, toTensor } = require("./lib/common.js");
const { zoomView } = require("./lib/crops.js");
const { loadData, attachRotations } = require("./lib/data.js");
const { backbone } = require("./lib/models.js");
const OUT = path.resolve(ROOT, process.env.OUT || "experiments/contenders/digits/fair"), EPOCHS = +(process.env.EPOCHS || 7), STEPS = +(process.env.STEPS || 120), FRESH = process.env.FRESH === "1";
const LAB = path.join(ROOT, "experiments/quarter-real"), WAY = { "slope-towards": 2, "slope-right": 3, "slope-left": 1, away: 0 };
const ZV = { gray: true, harsh: true, tilt: 0 };
const tensOf = m => m === "z" || m.length === 1 ? 0 : +m[0], unitsOf = m => m === "z" ? 10 : +m[m.length - 1];
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const locked = new Set(Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT, "locked/manifest.json"))).sessions));
  const { train } = loadData({ synth: true, tests: true });
  if (train.some(a => a.test && locked.has(a.test))) throw new Error("a locked session is in the training list");
  await attachRotations(train, process.env.QUARTER);
  const L = JSON.parse(fs.readFileSync(path.join(LAB, "sims.json"))), QC = JSON.parse(fs.readFileSync(path.join(LAB, "qc.json"))); QC.zwhite.q = 0;
  const refs = L.filter(a => /^ref /.test(a.set) && a.way in WAY && (FRESH || !/2026-11-(25|30)/.test(a.set)))
    .map(a => ({ file: a.file, cls: a.cls, box: [.13, .13, .87, .87], cam: true, rot: -a.ea + 90 * ((QC[a.cls].q + WAY[a.way]) % 4) }));
  const pool = {}; for (const m of MKS) pool[m] = { ref: [], real: [], syn: [] };
  for (const a of train) if (a.cls !== "none" && Array.isArray(a.box)) pool[mk(a.cls)][a.synth ? "syn" : "real"].push(a);
  for (const a of refs) pool[mk(a.cls)].ref.push(a);
  console.log(`digit reader, fresh reference photos ${FRESH ? "used" : "NOT used"}; per mark (reference rounds / other real / generated):`, MKS.map(m => `${m}:${pool[m].ref.length}/${pool[m].real.length}/${pool[m].syn.length}`).join(" "));
  const pick = m => { const p = pool[m], r = rnd(); const src = r < .4 && p.ref.length ? p.ref : r < .7 && p.real.length ? p.real : p.syn.length ? p.syn : p.real; return src[Math.floor(rnd() * src.length)]; };
  const batch = (n = 32) => Array.from({ length: n }, () => pick(MKS[Math.floor(rnd() * MKS.length)]));
  const base = await backbone();
  const g = tf.layers.globalAveragePooling2d({}).apply(base.outputs[0]);
  const h = tf.layers.dense({ units: 192, activation: "relu", name: "digits_h" }).apply(g);
  const model = tf.model({ inputs: base.inputs, outputs: [tf.layers.dense({ units: 3, activation: "softmax", name: "tens" }).apply(h), tf.layers.dense({ units: 11, activation: "softmax", name: "units" }).apply(h)] });
  const baseLayers = model.layers.filter(l => !/^(digits_h|tens|units|dropout|global_average)/.test(l.name));
  const xent = (p, y, n) => tf.losses.softmaxCrossEntropy(tf.oneHot(y, n).toFloat().mul(.95).add(.05 / n), tf.log(p.add(1e-7)));
  for (let ep = 0; ep < EPOCHS; ep++) {
    const warm = ep < 1; baseLayers.forEach(l => l.trainable = !warm);
    const opt = tf.train.adam(warm ? 1e-3 : 2.5e-4 * (1 - ep / EPOCHS) + 2e-5); let sum = 0; const t0 = Date.now();
    for (let s = 0; s < STEPS; s++) {
      const b = batch(); const x = toTensor(await Promise.all(b.map(a => zoomView(a, true, ZV))));
      const yt = tf.tensor1d(b.map(a => tensOf(mk(a.cls))), "int32"), yu = tf.tensor1d(b.map(a => unitsOf(mk(a.cls))), "int32");
      // batch-norm frozen (training: false), as every trainer here
      const cost = opt.minimize(() => { const [pt, pu] = model.apply(x, { training: false }); return xent(pt, yt, 3).add(xent(pu, yu, 11)); }, true);
      sum += cost.dataSync()[0]; tf.dispose([x, yt, yu, cost]);
    }
    opt.dispose();
    console.log(`round ${ep + 1}/${EPOCHS}: loss ${(sum / STEPS).toFixed(3)} (${Math.round((Date.now() - t0) / 1000)}s)`);
    await model.save("file://" + path.join(OUT, "digits"));
  }
  console.log("saved", path.relative(ROOT, path.join(OUT, "digits")));
})().catch(e => { console.error(e); process.exit(1); });

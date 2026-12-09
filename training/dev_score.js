// PRACTICE SCORE for a chocoprint model (9 Dec 2026): how well it matches photos it was NOT trained on against
// references from a DIFFERENT batch of chocolates. Used by tools/overnight.py to choose between training rounds, so
// the locked test set is only ever used once, at the gate, and is never tuned on.
//   PRINT=<folder with model.json> [DEV_WAY=slope-right] [OUT=<file.json>] node training/dev_score.js
// Questions: the fresh third-batch reference photos laid DEV_WAY (224 of them; the trainer leaves them out when given
// the same DEV_WAY). References: first-batch photos only (30 recordings per mark + the 28 Oct and 3 Nov rounds).
const { fs, path, tf, ROOT, MKS, mk, toTensor } = require("./lib/common.js");
const { zoomView } = require("./lib/crops.js");
const { loadData, attachRotations } = require("./lib/data.js");
const LAB = path.join(ROOT, "experiments/quarter-real"), WAY = { "slope-towards": 2, "slope-right": 3, "slope-left": 1, away: 0 }, DEV = process.env.DEV_WAY || "slope-right";
(async () => {
  const model = await tf.loadLayersModel("file://" + path.resolve(ROOT, process.env.PRINT, "model.json"));
  const { train } = loadData({ synth: false, tests: false, quiet: true }); await attachRotations(train, process.env.QUARTER);
  const gal = [], ask = [];
  for (const m of MKS) { const l = train.filter(a => a.cls !== "none" && Array.isArray(a.box) && mk(a.cls) === m), step = Math.max(1, l.length / 30); for (let i = 0; i < l.length && i / step < 30; i += step) gal.push(l[Math.floor(i)]); }
  const L = JSON.parse(fs.readFileSync(path.join(LAB, "sims.json"))), QC = JSON.parse(fs.readFileSync(path.join(LAB, "qc.json"))); QC.zwhite.q = 0;
  for (const a of L) { if (!/^ref /.test(a.set) || !(a.way in WAY)) continue; const it = { file: a.file, cls: a.cls, box: [.13, .13, .87, .87], rot: -a.ea + 90 * ((QC[a.cls].q + WAY[a.way]) % 4) };
    if (/2026-11-(25|30)/.test(a.set)) { if (a.way === DEV) ask.push(it); } else gal.push(it); }
  const embed = async list => { const out = []; for (let i = 0; i < list.length; i += 32) { const x = toTensor(await Promise.all(list.slice(i, i + 32).map(a => zoomView(a, false, { gray: true })))); const e = tf.tidy(() => { const v = model.predict(x); return v.div(tf.norm(v, 2, -1, true).add(1e-9)); }); out.push(...e.arraySync()); tf.dispose([x, e]); } return out; };
  const G = await embed(gal), Q = await embed(ask), GL = gal.map(a => mk(a.cls)); let right = 0, clear = 0, clearRight = 0; const conf = {};
  Q.forEach((q, i) => { const per = {}; G.forEach((g, j) => { (per[GL[j]] = per[GL[j]] || []).push(g.reduce((s, v, k) => s + v * q[k], 0)); });
    const sc = Object.entries(per).map(([m, ss]) => [m, ss.sort((a, b) => b - a).slice(0, 3).reduce((a, b) => a + b, 0) / 3]).sort((a, b) => b[1] - a[1]);
    const t = mk(ask[i].cls); if (sc[0][0] === t) right++; else conf[t + ">" + sc[0][0]] = (conf[t + ">" + sc[0][0]] || 0) + 1;
    if (sc[0][1] - sc[1][1] >= .08) { clear++; if (sc[0][0] === t) clearRight++; } });
  const r = { print: process.env.PRINT, dev_way: DEV, asked: ask.length, right, clear, clear_right: clearRight, confusions: Object.entries(conf).sort((a, b) => b[1] - a[1]) };
  if (process.env.OUT) fs.writeFileSync(path.resolve(ROOT, process.env.OUT), JSON.stringify(r));
  console.log(`practice score: ${right}/${ask.length} right; clear winner on ${clear}, of which right ${clearRight}; confused: ${r.confusions.slice(0, 10).map(([k, n]) => k + " x" + n).join(", ")}`);
})().catch(e => { console.error(e); process.exit(1); });

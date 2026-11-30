// SLOPE finder, run 3 (30 Nov): trained on chocolates REALLY turned on the table - the reference rounds of 25 Nov
// (slope towards you) and 30 Nov (slope to the left, slope to the right), 8 photos of each of the 28 chocolates per way,
// room light, fresh pieces. Runs 1-2 (train_slope.js) only had photos with the slope away (at the top), turned in
// software, which turns the light with the chocolate; here the light stays put while the slope moves, so the network
// has to learn the slope itself. Each real photo is also turned a quarter at a time (label moves with it) so every
// photo serves all four classes and no class is tied to one day's light.
//
// Classes, in picture terms with the phone held over the chocolate: 0 slope at the top (away from you, how Lorcan
// always places them), 1 right, 2 bottom (towards you), 3 left. sharp's rotate(+90) is clockwise: top -> right.
//
// Fair test: the 28 chocolates are split into 4 groups of 7; each fold trains on the other 21 and is judged on the
// left-out 7 only, on (A) their real turned photos at their true side (no software turn) and (B) the held-back test
// sessions' close-ups of those chocolates, slope at the top as placed (real, side 0), and the same turned four ways.
// Usage: PATH="$HOME/.local/node20/bin:$PATH" node training/train_slope_turned.js
//        FOLDS=4 (default; 0 = no folds, train on everything and save to OUT/model) EPOCHS=12 AWAY=1 (add slope-away
//        training photos) OUT=experiments/slope-turned
const { fs, path, tf, at, IDS, rnd, between, shuffle, toTensor } = require("./lib/common.js");
const { view } = require("./lib/view.js");
const { readerCrop } = require("./lib/crops.js");
const { loadData } = require("./lib/data.js");
const OUT = path.resolve(process.env.OUT || at("experiments/slope-turned")), EPOCHS = +(process.env.EPOCHS || 12), BATCH = 32;
const FOLDS = +(process.env.FOLDS ?? 4), AWAY = process.env.AWAY !== "0";
const SIDE = { "slope-towards": 2, "slope-left": 3, "slope-right": 1 };
const NAMES = ["top (away)", "right", "bottom (towards)", "left"];

// the real turned photos
const turned = [];
for (const round of ["reference/2026-11-25", "reference/2026-11-30"]) {
  const d = at(`${round}/closeup`);
  for (const c of fs.readdirSync(d)) for (const f of fs.readdirSync(path.join(d, c))) {
    const way = Object.keys(SIDE).find(w => f.startsWith(w + "-"));
    if (way) turned.push({ file: path.join(d, c, f), cls: c, side: SIDE[way], kind: "turned" });
  }
}
// slope-away photos: the ordinary training photos (cropped like the reader's input), side 0
let away = AWAY ? loadData({ synth: false, tests: true, quiet: true }).train.filter(a => a.cls !== "none" && Array.isArray(a.box)).map(a => ({ ...a, side: 0, kind: "away" })) : [];
// slope-away close-ups from the older reference rounds (28 Oct, 3 Nov: same capture page as the turned rounds, lamp
// and window light, older pieces, placed slope away as always), side 0. AWAYREF=1 adds them (run 4).
if (process.env.AWAYREF === "1") for (const round of ["reference/2026-10-28", "reference/2026-11-03"]) {
  const d = at(`${round}/closeup`);
  for (const c of fs.readdirSync(d)) for (const f of fs.readdirSync(path.join(d, c))) away.push({ file: path.join(d, c, f), cls: c, side: 0, kind: "ref" });
}
// the held-back sessions' close-ups: real slope-away pictures from the phone
const held = JSON.parse(fs.readFileSync(at("training/sessions.json"))).heldBack;
const heldFiles = held.flatMap(s => { const d = at(`tests/${s}/closeup`); return fs.existsSync(d) ? fs.readdirSync(d).filter(c => IDS.includes(c)).flatMap(c => fs.readdirSync(path.join(d, c)).map(f => ({ file: path.join(d, c, f), cls: c, sess: s }))) : []; });

function model() {
  const m = tf.sequential();
  m.add(tf.layers.averagePooling2d({ inputShape: [224, 224, 3], poolSize: 2 }));
  for (const f of [16, 32, 48, 64, 64]) { m.add(tf.layers.conv2d({ filters: f, kernelSize: 3, strides: 2, padding: "same", activation: "relu" })); m.add(tf.layers.batchNormalization({ momentum: .9 })); }
  m.add(tf.layers.globalAveragePooling2d({})); m.add(tf.layers.dropout({ rate: .2 })); m.add(tf.layers.dense({ units: 4, activation: "softmax" }));
  m.compile({ optimizer: tf.train.adam(1e-3), loss: "categoricalCrossentropy", metrics: ["accuracy"] });
  return m;
}
const aug = (r, soft) => ({ angle: r * 90 + between(-15, 15) || 0.1, light: between(.6, 1.4), sat: between(.8, 1.2), hue: between(-6, 6), ...(rnd() < .3 ? { blur: between(.3, 1.2) } : {}), ...(rnd() < soft ? { lowres: Math.round(between(90, 170)) } : {}) });
const load = (a, opts) => a.kind === "away" ? (() => { const [cx, cy, s] = readerCrop(a, true); return view(a.file, cx, cy, s, opts); })() : view(a.file, .5, .5, 1, opts);

async function predict(m, list, turn = 0) {
  const out = [];
  for (let i = 0; i < list.length; i += 16) {
    const b = list.slice(i, i + 16);
    const x = toTensor(await Promise.all(b.map(a => view(a.file, .5, .5, 1, { angle: turn * 90 || 0.1 }))));   // always through the turn path, framed like training
    out.push(...tf.tidy(() => m.predict(x).argMax(1)).arraySync()); tf.dispose(x);
  }
  return out;
}
const conf = () => [0, 1, 2, 3].map(() => [0, 0, 0, 0]);
async function judge(m, tTest, hTest, tally) {
  const pA = await predict(m, tTest);
  tTest.forEach((a, i) => { tally.A[a.side][pA[i]]++; if (a.cls === "6" || a.cls === "9") tally.A69[+(pA[i] === a.side)]++; });
  for (let k = 0; k < 4; k++) {
    const pB = await predict(m, hTest, k);
    hTest.forEach((a, i) => { tally.B[k][pB[i]]++; if (a.cls === "6" || a.cls === "9") tally.B69[+(pB[i] === k)]++; });
  }
}
function show(label, cm) {
  const right = cm.reduce((s, r, i) => s + r[i], 0), all = cm.flat().reduce((s, v) => s + v, 0);
  console.log(`${label}: right ${right}/${all} (${(100 * right / Math.max(1, all)).toFixed(1)}%)`);
  cm.forEach((r, i) => { const n = r.reduce((s, v) => s + v, 0); if (n) console.log(`   truly ${NAMES[i].padEnd(17)} said: ${r.map((v, j) => `${NAMES[j].split(" ")[0]} ${v}`).join(", ")}`); });
}

async function trainOn(trainSet, label) {
  const m = model();
  for (let ep = 0; ep < EPOCHS; ep++) {
    const order = shuffle(trainSet.slice()); let loss = 0, n = 0;
    for (let i = 0; i < order.length; i += BATCH) {
      const b = order.slice(i, i + BATCH), rs = b.map(() => Math.floor(rnd() * 4));
      const x = toTensor(await Promise.all(b.map((a, j) => load(a, aug(rs[j], a.kind === "away" ? .8 : .3)))));
      const y = tf.oneHot(tf.tensor1d(b.map((a, j) => (a.side + rs[j]) % 4), "int32"), 4).toFloat();
      const h = await m.trainOnBatch(x, y); loss += h[0]; n++; tf.dispose([x, y]);
    }
    console.log(`${label}round ${ep + 1}/${EPOCHS}: loss ${(loss / n).toFixed(3)}`);
  }
  return m;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  console.log(`turned photos: ${turned.length} (${[1, 2, 3].map(s => `${NAMES[s]} ${turned.filter(a => a.side === s).length}`).join(", ")}); slope-away training photos: ${away.length}; held-back close-ups: ${heldFiles.length}`);
  if (!FOLDS) {
    const m = await trainOn([...turned, ...away], "");
    await m.save("file://" + path.join(OUT, "model"));
    console.log(`saved ${path.join(OUT, "model")}`);
    return;
  }
  const order = shuffle(IDS.slice()), groups = [...Array(FOLDS)].map((_, g) => order.filter((_, i) => i % FOLDS === g));
  const tally = { A: conf(), B: conf(), A69: [0, 0], B69: [0, 0] };
  for (let g = 0; g < FOLDS; g++) {
    const out = new Set(groups[g]);
    console.log(`\nfold ${g + 1}/${FOLDS}: left out ${groups[g].join(", ")}`);
    const m = await trainOn([...turned, ...away].filter(a => !out.has(a.cls)), "  ");
    const one = { A: conf(), B: conf(), A69: [0, 0], B69: [0, 0] };
    await judge(m, turned.filter(a => out.has(a.cls)), heldFiles.filter(a => out.has(a.cls)), one);
    show("  (A) left-out chocolates really turned", one.A);
    show("  (B) held-back close-ups turned four ways", one.B);
    for (const k of ["A", "B"]) one[k].forEach((r, i) => r.forEach((v, j) => tally[k][i][j] += v));
    tally.A69[0] += one.A69[0]; tally.A69[1] += one.A69[1]; tally.B69[0] += one.B69[0]; tally.B69[1] += one.B69[1];
    m.dispose();
  }
  console.log(`\n=== all ${FOLDS} folds (every chocolate judged by a model that never saw it) ===`);
  show("(A) really turned on the table (photos of 25 + 30 Nov)", tally.A);
  console.log(`   N°6 and N°9: ${tally.A69[1]}/${tally.A69[0] + tally.A69[1]}`);
  show("(B) held-back test close-ups, slope away as placed, turned four ways in software", tally.B);
  console.log(`   N°6 and N°9: ${tally.B69[1]}/${tally.B69[0] + tally.B69[1]}; as placed (no turn): ${tally.B[0][0]}/${tally.B[0].reduce((s, v) => s + v, 0)}`);
  fs.writeFileSync(path.join(OUT, "folds.json"), JSON.stringify({ when: new Date().toISOString(), FOLDS, EPOCHS, AWAY, groups, tally }, null, 1));
})();

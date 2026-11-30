// WHICH WAY UP on real photos, step 1 (30 Nov): give every real close-up a "which way up" label without trusting the
// which-way-up model (trained on drawings only, wrong on 29 of 80 real 6/9 tries).
//
// The physical fact used: the number sits in a fixed position relative to the chocolate's one sloped side (Julien's 3D
// model; every N°10 lies upside down under its slope). So for each chocolate there is ONE quarter q_c that stands its
// number up when the slope is at the top (away from the camera person, how every photo before 25 Nov was placed).
// q_c is measured on the turned reference rounds of 25 Nov (slope towards) and 30 Nov (slope left, right), which are
// NOT in the gallery: each photo is squared up with the edge maths, turned each of four quarters, and the chocoprint
// says which turn matches the photo's own chocolate best; every photo then votes for q_c after undoing its known turn.
// The three ways must agree - that also checks the turn directions.
//
// q (as the scanner): after squaring up, turn the picture clockwise by 90*q to stand the number up.
// Slope towards: q_c + 2. Slope to the right (the chocolate turned a quarter clockwise): q_c + 3. Left: q_c + 1.
// Output: experiments/quarter-real/qc.json (q_c per chocolate with its votes) and sims.json (per photo: edge angle and
// the chocoprint's match to its own chocolate at each quarter) - step 2 (train_quarter_real.js) uses both.
// Usage: PATH="$HOME/.local/node20/bin:$PATH" node training/quarter_real_labels.js
const { fs, path, tf, ROOT, S, IDS, mk, toGray, toTensor } = require("./lib/common.js");
const sharp = require("sharp");
const { edgeAngle } = require("./align_lib.js");
const { printScores } = require("./lib/evaluate.js");
const OUT = path.join(ROOT, "experiments/quarter-real"), MODEL = path.join(ROOT, "app/model6");
const WAY = { "slope-towards": 2, "slope-right": 3, "slope-left": 1 };

async function turnCrop(buf, deg, frac) {   // as phone_vs_laptop.js / the gallery tool: turn clockwise, mirror-padded, keep the middle
  const big = await sharp(buf, { raw: { width: S, height: S, channels: 3 } }).extend({ top: S / 2, bottom: S / 2, left: S / 2, right: S / 2, extendWith: "mirror" })
    .rotate(deg, { background: "#808080" }).raw().toBuffer({ resolveWithObject: true });
  const side = Math.round(S * frac), left = Math.round((big.info.width - side) / 2), top = Math.round((big.info.height - side) / 2);
  return sharp(big.data, { raw: big.info }).extract({ left, top, width: side, height: side }).resize(S, S).removeAlpha().raw().toBuffer();
}
function photos() {
  const list = [];
  for (const r of ["2026-11-25", "2026-11-30", "2026-10-28", "2026-11-03"]) {
    const d = path.join(ROOT, "reference", r, "closeup");
    for (const c of fs.readdirSync(d)) if (IDS.includes(c)) for (const f of fs.readdirSync(path.join(d, c))) {
      const way = Object.keys(WAY).find(w => f.startsWith(w + "-"));
      list.push({ file: path.join(d, c, f), cls: c, set: "ref " + r, way: way || "away", burst: `${r}|${c}|${way || f.split("-")[0]}` });
    }
  }
  for (const t of fs.readdirSync(path.join(ROOT, "tests"))) {
    const d = path.join(ROOT, "tests", t, "closeup"); if (!fs.existsSync(d)) continue;
    for (const c of fs.readdirSync(d)) if (IDS.includes(c)) for (const f of fs.readdirSync(path.join(d, c))) list.push({ file: path.join(d, c, f), cls: c, set: t, way: "away", n: +f.replace(/\D/g, "") });
  }
  return list;
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const printer = await tf.loadLayersModel("file://" + path.join(MODEL, "print/model.json"));
  const gal = JSON.parse(fs.readFileSync(path.join(MODEL, "gallery.json")));
  const list = photos(); console.log(`${list.length} real close-ups`);
  for (let i = 0; i < list.length; i += 8) {
    await Promise.all(list.slice(i, i + 8).map(async a => {
      const raw = await sharp(a.file).resize(S, S).removeAlpha().raw().toBuffer();
      a.ea = edgeAngle(new Uint8Array(raw), S).angle;
      const crops = await Promise.all([0, 1, 2, 3].map(q => turnCrop(raw, -a.ea + 90 * q, gal.zoom)));
      const x = toTensor(crops.map(c => gal.gray ? toGray(c) : c));
      const v = tf.tidy(() => { const e = printer.predict(x); return e.div(tf.norm(e, 2, -1, true).add(1e-9)); }).arraySync(); x.dispose();
      a.sims = v.map(vec => +printScores(vec, gal.entries, 20, 3).byMark[mk(a.cls)].toFixed(4));
    }));
    if (i % 400 === 0) console.log(`  ${i}/${list.length}`);
  }
  // q_c from the turned rounds: each burst (8 near-identical shots) votes once, by its summed match per quarter
  const bursts = {};
  for (const a of list.filter(a => a.way !== "away" && a.set.startsWith("ref"))) (bursts[a.burst] = bursts[a.burst] || { cls: a.cls, way: a.way, s: [0, 0, 0, 0], n: 0 }), bursts[a.burst].s = bursts[a.burst].s.map((v, q) => v + a.sims[q]), bursts[a.burst].n++;
  const qc = {};
  for (const c of IDS) {
    const votes = Object.values(bursts).filter(b => b.cls === c).map(b => {
      const best = b.s.indexOf(Math.max(...b.s)), sorted = [...b.s].sort((u, w) => w - u);
      return { way: b.way, q: (best - WAY[b.way] + 8) % 4, margin: +((sorted[0] - sorted[1]) / b.n).toFixed(3) };
    });
    const tally = [0, 0, 0, 0]; votes.forEach(v => tally[v.q] += v.margin);
    qc[c] = { q: tally.indexOf(Math.max(...tally)), votes };
  }
  fs.writeFileSync(path.join(OUT, "qc.json"), JSON.stringify(qc, null, 1));
  fs.writeFileSync(path.join(OUT, "sims.json"), JSON.stringify(list));
  for (const c of IDS) console.log(`${c.padEnd(6)} q_c ${qc[c].q}   ${qc[c].votes.map(v => `${v.way.replace("slope-", "")}→${v.q} (${v.margin})`).join("  ")}`);
  // how often the slope-away photos' own best quarter agrees with q_c, per set
  const sets = [...new Set(list.map(a => a.set))];
  for (const s of sets) {
    const xs = list.filter(a => a.set === s && a.way === "away"); if (!xs.length) continue;
    const agree = xs.filter(a => a.sims.indexOf(Math.max(...a.sims)) === qc[a.cls].q).length;
    console.log(`${s.padEnd(14)} slope-away photos whose best-matching quarter is q_c: ${agree}/${xs.length}`);
  }
})().catch(e => { console.error(e); process.exit(1); });

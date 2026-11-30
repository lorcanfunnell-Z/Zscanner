// WHICH WAY UP, the whole chain (30 Nov): does a better which-way-up model make the CHOCOPRINT name the right chocolate
// when the chocolate is put down any way round? Each held-back close-up is turned 0, 90, 180 and 270 degrees, then goes
// through the scanner's own steps on the laptop (edge maths squares it up, the which-way-up model picks the turn, the
// number is zoomed and matched against the gallery), once with each model given. Prints how often the chocoprint's top
// mark is the true chocolate, per session and turn, plus the lookalike pairs.
// Usage: PATH="$HOME/.local/node20/bin:$PATH" node training/quarter_pipeline_check.js app/model6/quarter/model.json experiments/quarter-real-final/model/model.json
const { fs, path, tf, ROOT, S, IDS, mk, toGray, toTensor } = require("./lib/common.js");
const sharp = require("sharp");
const { edgeAngle } = require("./align_lib.js");
const { printScores } = require("./lib/evaluate.js");
const { sessions } = require("./lib/data.js");
const MODELS = process.argv.slice(2), MODEL = path.join(ROOT, "app/model6");
async function turnCrop(buf, deg, frac) {
  const big = await sharp(buf, { raw: { width: S, height: S, channels: 3 } }).extend({ top: S / 2, bottom: S / 2, left: S / 2, right: S / 2, extendWith: "mirror" })
    .rotate(deg, { background: "#808080" }).raw().toBuffer({ resolveWithObject: true });
  const side = Math.round(S * frac), left = Math.round((big.info.width - side) / 2), top = Math.round((big.info.height - side) / 2);
  return sharp(big.data, { raw: big.info }).extract({ left, top, width: side, height: side }).resize(S, S).removeAlpha().raw().toBuffer();
}
(async () => {
  const printer = await tf.loadLayersModel("file://" + path.join(MODEL, "print/model.json"));
  const gal = JSON.parse(fs.readFileSync(path.join(MODEL, "gallery.json")));
  const qs = await Promise.all(MODELS.map(m => tf.loadLayersModel("file://" + path.resolve(m))));
  const HELD = sessions().heldBack, items = [];
  for (const s of HELD) { const d = path.join(ROOT, "tests", s, "closeup"); if (fs.existsSync(d)) for (const c of fs.readdirSync(d)) if (IDS.includes(c)) for (const f of fs.readdirSync(path.join(d, c))) items.push({ file: path.join(d, c, f), cls: c, sess: s }); }
  const embed = async raw => { const x = toTensor([gal.gray ? toGray(raw) : raw]); const v = tf.tidy(() => { const e = printer.predict(x); return e.div(tf.norm(e, 2, -1, true).add(1e-9)); }); const o = Array.from(v.dataSync()); tf.dispose([x, v]); return o; };
  const top = vec => Object.entries(printScores(vec, gal.entries, 20, 3).byMark).sort((a, b) => b[1] - a[1])[0][0];
  const res = MODELS.map(() => ({}));   // res[m][sess|turn] = [ok, n]; also per class
  const bump = (o, k, ok) => { o[k] = o[k] || [0, 0]; o[k][0] += ok; o[k][1]++; };
  let done = 0;
  for (const a of items) {
    const raw0 = await sharp(a.file).resize(S, S).removeAlpha().raw().toBuffer();
    for (let k = 0; k < 4; k++) {
      const raw = k ? await turnCrop(raw0, 90 * k, 1) : raw0;   // the chocolate put down a quarter-turn further round each time
      const ea = edgeAngle(new Uint8Array(raw), S).angle, sq = toTensor([await turnCrop(raw, -ea, 1)]);
      for (let m = 0; m < qs.length; m++) {
        const p = qs[m].predict(sq).arraySync()[0], q = p.indexOf(Math.max(...p));
        const ok = +(top(await embed(await turnCrop(raw, -ea + 90 * q, gal.zoom))) === mk(a.cls));
        bump(res[m], `${a.sess}|all`, ok); bump(res[m], `all|${k * 90}`, ok); bump(res[m], `cls|${a.cls}`, ok); bump(res[m], "all|all", ok);
      }
      sq.dispose();
    }
    if (++done % 50 === 0) console.log(`  ${done}/${items.length}`);
  }
  const f = v => v ? `${v[0]}/${v[1]} (${(100 * v[0] / v[1]).toFixed(1)}%)` : "-";
  console.log(`\nchocoprint names the true chocolate, held-back close-ups put down four ways round (${items.length} x 4):`);
  console.log(`${"".padEnd(14)}${MODELS.map(m => path.basename(path.dirname(m)).padEnd(26)).join("")}`);
  for (const key of ["all|all", ...[0, 90, 180, 270].map(t => `all|${t}`), ...HELD.map(s => `${s}|all`), ...["6", "9", "17", "19", "13", "21", "22", "24", "10", "12"].map(c => `cls|${c}`)])
    console.log(`${key.replace("|all", "").replace("all|", "turned ").replace("cls|", "N°").padEnd(14)}${res.map(r => f(r[key]).padEnd(26)).join("")}`);
})().catch(e => { console.error(e); process.exit(1); });

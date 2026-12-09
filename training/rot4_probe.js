// Probe (9 Dec 2026): every locked close-up's chocoprint at ALL FOUR quarter turns, with the which-way-up model's own
// scores, so decision ideas that do not trust one rotation can be tried in seconds afterwards (training/rot4_rules.py).
//   node training/rot4_probe.js   -> experiments/contenders/rot4/raw4.json
// Also reads SRC=<sims.json-style list> to embed the turned reference photos the same way (for a leave-out gallery).
const { fs, path, tf, ROOT, S, toTensor, toGray } = require("./lib/common.js");
const sharp = require("sharp");
const { edgeAngle } = require("./align_lib.js");
const LIVE = path.join(ROOT, process.env.MODEL || "app/model6"), OUT = path.join(ROOT, "experiments/contenders/rot4");
async function turnCrop(buf, deg, frac) {
  const big = await sharp(buf, { raw: { width: S, height: S, channels: 3 } }).extend({ top: S / 2, bottom: S / 2, left: S / 2, right: S / 2, extendWith: "mirror" })
    .rotate(deg, { background: "#808080" }).raw().toBuffer({ resolveWithObject: true });
  const side = Math.round(S * frac), left = Math.round((big.info.width - side) / 2), top = Math.round((big.info.height - side) / 2);
  return sharp(big.data, { raw: big.info }).extract({ left, top, width: side, height: side }).resize(S, S).removeAlpha().raw().toBuffer();
}
(async () => {
  let items;
  if (process.env.SRC) items = JSON.parse(fs.readFileSync(path.resolve(ROOT, process.env.SRC))).map(a => ({ id: path.relative(ROOT, a.file), truth: a.cls, file: a.file, set: a.set, way: a.way }));
  else items = JSON.parse(fs.readFileSync(path.join(ROOT, "locked/manifest.json"))).items.filter(i => i.files.closeup).map(i => ({ id: i.id, truth: i.truth, file: path.join(ROOT, i.files.closeup.path) }));
  const quarter = await tf.loadLayersModel("file://" + path.join(LIVE, "quarter/model.json")), printer = await tf.loadLayersModel("file://" + path.join(LIVE, "print/model.json"));
  const gal = JSON.parse(fs.readFileSync(path.join(LIVE, "gallery.json"))), rows = {};
  for (let i = 0; i < items.length; i += 8) {
    const b = items.slice(i, i + 8);
    const raws = await Promise.all(b.map(a => sharp(a.file).resize(S, S).removeAlpha().raw().toBuffer()));
    const es = raws.map(r => edgeAngle(new Uint8Array(r), S).angle);
    const sq = toTensor(await Promise.all(raws.map((r, j) => turnCrop(r, -es[j], 1)))); const pq = quarter.predict(sq).arraySync(); sq.dispose();
    const bufs = []; for (let j = 0; j < b.length; j++) for (let q = 0; q < 4; q++) bufs.push(turnCrop(raws[j], -es[j] + 90 * q, gal.zoom).then(gal.gray ? toGray : v => v));
    const x = toTensor(await Promise.all(bufs)); const e = tf.tidy(() => { const v = printer.predict(x); return v.div(tf.norm(v, 2, -1, true).add(1e-9)); }); const E = e.arraySync(); tf.dispose([x, e]);
    b.forEach((a, j) => { rows[a.id] = { truth: a.truth, set: a.set, way: a.way, ea: +es[j].toFixed(2), pq: pq[j].map(v => +v.toFixed(4)), vec: [0, 1, 2, 3].map(q => E[j * 4 + q].map(v => +v.toFixed(4))) }; });
    process.stdout.write(`\r${Math.min(i + 8, items.length)}/${items.length}`);
  }
  fs.mkdirSync(OUT, { recursive: true }); const f = path.join(OUT, process.env.SRC ? "raw4-refs.json" : "raw4.json");
  fs.writeFileSync(f, JSON.stringify({ rows })); console.log("\nwrote " + path.relative(ROOT, f));
})().catch(e => { console.error(e); process.exit(1); });

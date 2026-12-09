// Contender "gallery-fresh" (9 Dec 2026): the live gallery plus the reference rounds of 25 and 30 Nov (the fresh third
// batch, every chocolate turned slope-towards, -left and -right: 672 photos that were never added to the gallery).
// Each photo's way up is KNOWN from how it was laid (experiments/quarter-real: training/quarter_real_labels.js), so the
// reference is stood upright by that, not by the which-way-up model - an upside-down reference would teach 6 as 9.
// Writes a full model folder (the gallery is the only thing that differs) for tools/gate.py try:
//   node training/contender_gallery.js            -> experiments/contenders/gallery-fresh/model/
// Options: ONLY=cond1,cond2 (e.g. slope-towards), PER=<max photos per chocolate and condition>, OUT=<name>
const { fs, path, tf, ROOT, S, mk, toTensor, toGray } = require("./lib/common.js");
const sharp = require("sharp");
const LIVE = path.join(ROOT, "app/model6"), NAME = process.env.OUT || "gallery-fresh", OUT = path.join(ROOT, "experiments/contenders", NAME, "model");
const LAB = path.join(ROOT, "experiments/quarter-real"), WAY = { "slope-towards": 2, "slope-right": 3, "slope-left": 1, "slope-away": 0 };
async function turnCrop(buf, deg, frac) {   // as tools/add_to_gallery.js
  const big = await sharp(buf, { raw: { width: S, height: S, channels: 3 } }).extend({ top: S / 2, bottom: S / 2, left: S / 2, right: S / 2, extendWith: "mirror" })
    .rotate(deg, { background: "#808080" }).raw().toBuffer({ resolveWithObject: true });
  const side = Math.round(S * frac), left = Math.round((big.info.width - side) / 2), top = Math.round((big.info.height - side) / 2);
  return sharp(big.data, { raw: big.info }).extract({ left, top, width: side, height: side }).resize(S, S).removeAlpha().raw().toBuffer();
}
(async () => {
  const L = JSON.parse(fs.readFileSync(path.join(LAB, "sims.json"))), QC = JSON.parse(fs.readFileSync(path.join(LAB, "qc.json"))); QC.zwhite.q = 0;
  const only = process.env.ONLY ? process.env.ONLY.split(",") : null, per = +(process.env.PER || 99), seen = {};
  const items = L.filter(a => /^ref 2026-11-(25|30)$/.test(a.set) && a.way in WAY && (!only || only.includes(a.way)))
    .filter(a => { const k = a.cls + "|" + a.way + "|" + a.set; seen[k] = (seen[k] || 0) + 1; return seen[k] <= per; });
  const printer = await tf.loadLayersModel("file://" + path.join(LIVE, "print/model.json")), gal = JSON.parse(fs.readFileSync(path.join(LIVE, "gallery.json")));
  const before = gal.entries.length, added = {};
  for (let i = 0; i < items.length; i += 16) {
    const b = items.slice(i, i + 16);
    const raws = await Promise.all(b.map(a => sharp(a.file).resize(S, S).removeAlpha().raw().toBuffer()));
    const rots = b.map(a => -a.ea + 90 * ((QC[a.cls].q + WAY[a.way]) % 4));
    const x = toTensor(await Promise.all(raws.map((r, j) => turnCrop(r, rots[j], gal.zoom).then(gal.gray ? toGray : v => v))));
    const e = tf.tidy(() => { const v = printer.predict(x); return v.div(tf.norm(v, 2, -1, true).add(1e-9)); }); const E = e.arraySync(); tf.dispose([x, e]);
    b.forEach((a, j) => { gal.entries.push([mk(a.cls), E[j].map(v => Math.round(v * 1e3) / 1e3)]); added[mk(a.cls)] = (added[mk(a.cls)] || 0) + 1; });
  }
  gal.sources = [...(gal.sources || []), { session: "reference 2026-11-25 and 2026-11-30 (fresh third batch, turned; way up from how each was laid)", added: items.length, date: new Date().toISOString().slice(0, 10) }];
  fs.mkdirSync(OUT, { recursive: true });
  for (const p of ["finder", "reader", "quarter", "print"]) { fs.mkdirSync(path.join(OUT, p), { recursive: true }); for (const f of fs.readdirSync(path.join(LIVE, p))) if (!f.startsWith(".")) fs.copyFileSync(path.join(LIVE, p, f), path.join(OUT, p, f)); }
  fs.copyFileSync(path.join(LIVE, "meta.json"), path.join(OUT, "meta.json"));
  fs.writeFileSync(path.join(OUT, "gallery.json"), JSON.stringify(gal));
  console.log(`gallery ${before} -> ${gal.entries.length} references (${items.length} added: ${Object.entries(added).map(([k, n]) => k + ":" + n).join(" ")})`);
})().catch(e => { console.error(e); process.exit(1); });

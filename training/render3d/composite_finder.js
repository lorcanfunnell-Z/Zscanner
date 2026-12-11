// 3D test, finder (11 Dec 2026): paste see-through Blender renders of the chocolate (render.py with TRANSPARENT=1, the
// ground kept as a shadow catcher, so each render brings its own light and shadow) into the real cluttered "Nothing"
// photos (training-photos-wide/none: desks, keyboard, papers, mug), small to medium, to teach the finder to find a
// chocolate from further back. Output: <out>/<chocolate>/<n>.jpg + boxes.json in the whole-frame [x0,y0,x1,y1] format
// train_finder.js reads with CUTPASTE=<out>. The box is the chocolate's own pixels (alpha >= 0.98), not its shadow.
// The distance sessions it is judged on (tests/test-9..11) share no photo with these backgrounds.
// Usage: node training/render3d/composite_finder.js <renders dir> <views json> <out dir> [count 1500]
const fs = require("fs"), path = require("path"), sharp = require("sharp");
const ROOT = path.join(__dirname, "../.."), [RD, VJ, OUT] = process.argv.slice(2, 5).map(p => path.resolve(p)), COUNT = +(process.argv[5] || 1500), C = 640;
let seed = 20261211; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296), between = (a, b) => a + (b - a) * rnd();
const BG = path.join(ROOT, "training-photos-wide/none"), bgs = fs.readdirSync(BG).filter(f => /\.jpe?g$/i.test(f)).map(f => path.join(BG, f));
const views = JSON.parse(fs.readFileSync(VJ)).filter(v => fs.existsSync(path.join(RD, v.file)));
(async () => {
  // each render once: crop to the chocolate plus its shadow, remember where the chocolate itself is inside that crop
  const cut = [];
  for (const v of views) {
    const { data, info } = await sharp(path.join(RD, v.file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const W = info.width, H = info.height; let a = [W, H, 0, 0], b = [W, H, 0, 0];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const al = data[(y * W + x) * 4 + 3];
      if (al > 8) { a[0] = Math.min(a[0], x); a[1] = Math.min(a[1], y); a[2] = Math.max(a[2], x); a[3] = Math.max(a[3], y); }
      if (al >= 250) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } }
    if (b[2] <= b[0]) continue;
    // the shadow (alpha below the chocolate's) fades out towards the cut's edges, so the render frame never shows as a
    // hard dark square, and is lightened by a random amount (real shadows here range from none to soft)
    const cw = a[2] - a[0] + 1, ch = a[3] - a[1] + 1, px = Buffer.alloc(cw * ch * 4), fade = .2 * Math.min(cw, ch), dark = between(.35, .85);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const i = ((y + a[1]) * W + x + a[0]) * 4, o = (y * cw + x) * 4;
      data.copy(px, o, i, i + 4); if (px[o + 3] < 250) px[o + 3] = Math.round(px[o + 3] * dark * Math.min(1, Math.min(x, y, cw - 1 - x, ch - 1 - y) / fade)); }
    const png = await sharp(px, { raw: { width: cw, height: ch, channels: 4 } }).png().toBuffer();
    cut.push({ id: v.id, png, w: a[2] - a[0] + 1, h: a[3] - a[1] + 1, choc: [b[0] - a[0], b[1] - a[1], b[2] - a[0] + 1, b[3] - a[1] + 1] });
  }
  fs.mkdirSync(OUT, { recursive: true }); const boxes = {};
  for (let n = 0; n < COUNT; n++) {
    const c = cut[Math.floor(rnd() * cut.length)], bg = bgs[Math.floor(rnd() * bgs.length)];
    const frac = Math.exp(between(Math.log(.07), Math.log(.4)));   // chocolate width as a share of the frame: arm's length to close
    const k = frac * C / (c.choc[2] - c.choc[0]), w = Math.max(4, Math.round(c.w * k)), h = Math.max(4, Math.round(c.h * k));
    if (w >= C || h >= C) { n--; continue; }
    const left = Math.floor(between(0, C - w)), top = Math.floor(between(0, C - h)), light = between(.75, 1.15);
    const fg = await sharp(c.png).resize(w, h).linear([light, light, light, 1], [0, 0, 0, 0]).blur(rnd() < .4 ? between(.3, 1.2) : .3).png().toBuffer();
    const f = `${c.id}/${String(n).padStart(4, "0")}.jpg`; fs.mkdirSync(path.join(OUT, c.id), { recursive: true });
    await sharp(bg).resize(C, C, { fit: "cover" }).rotate(90 * Math.floor(rnd() * 4)).composite([{ input: fg, left, top }]).jpeg({ quality: between(70, 92) | 0 }).toFile(path.join(OUT, f));
    boxes[f] = [(left + c.choc[0] * k) / C, (top + c.choc[1] * k) / C, (left + c.choc[2] * k) / C, (top + c.choc[3] * k) / C].map(v => +v.toFixed(4));
  }
  fs.writeFileSync(path.join(OUT, "boxes.json"), JSON.stringify(boxes));
  console.log(`${COUNT} composites from ${cut.length} renders on ${bgs.length} real backgrounds -> ${path.relative(ROOT, OUT)}`);
})().catch(e => { console.error(e); process.exit(1); });

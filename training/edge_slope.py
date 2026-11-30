# Edge maths slope finder (experiment, 30 Nov). From roughly overhead, three sides of the chocolate go straight up
# (no gap between the outline and the number face) and one slopes in by ~8 mm of ~26 mm (a band ~30% of the width).
# Per close-up: square the picture up by its edge angle (same idea as the app's edgeAngle), find the chocolate's
# outline against the background, then on each of the four sides measure the strip just inside the outline against
# the middle of the face. The side whose strip differs most (brighter or darker band, and/or an edge parallel to the
# outline) is called the slope.
# FROZEN 30 Nov (before Lorcan's slope-away round, so that round is a fair test): per side score = edge * bandDiff
# ("edge" = strongest step in the grey profile 12-40% in from the outline, against the profile's median step; "bandDiff"
# = the strip 3-17% inside the real outline against the middle of the face, in face standard deviations). Four-way
# answer = the side with the highest score. Top-vs-bottom (the 6/9 question) = the larger of the top and bottom
# scores, "sure" when it is at least twice the other. Second rule, also declared now: edge/4 + bandDiff.
# Usage: python3 training/edge_slope.py [extra reference folder with slope-away photos ...]
#        -> experiments/edge-slope/features.json and the scores per set.
import json, os, sys, glob
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # training/ -> repo
OUT = os.path.join(ROOT, "experiments/edge-slope"); os.makedirs(OUT, exist_ok=True)
SIDE = {"slope-towards": 2, "slope-left": 3, "slope-right": 1}
NAMES = ["top", "right", "bottom", "left"]

def sets(extra=()):
    items = []
    for r in extra:                                                        # new rounds: every photo slope away (side 0)
        for f in glob.glob(f"{os.path.abspath(r)}/closeup/*/*.jpg"):
            if not any(os.path.basename(f).startswith(w + "-") for w in SIDE): items.append(dict(file=f, side=0, set="new " + os.path.basename(os.path.abspath(r)), cls=f.split("/")[-2]))
    for r in ["reference/2026-11-25", "reference/2026-11-30"]:
        for f in glob.glob(f"{ROOT}/{r}/closeup/*/*.jpg"):
            b = os.path.basename(f); way = next((w for w in SIDE if b.startswith(w + "-")), None)
            if way: items.append(dict(file=f, side=SIDE[way], set="turned " + r[-5:], cls=f.split("/")[-2]))
    for r in ["reference/2026-10-28", "reference/2026-11-03"]:
        for f in glob.glob(f"{ROOT}/{r}/closeup/*/*.jpg"):
            items.append(dict(file=f, side=0, set="away ref", cls=f.split("/")[-2]))
    held = json.load(open(f"{ROOT}/training/sessions.json"))["heldBack"]
    for s in held:
        for f in glob.glob(f"{ROOT}/tests/{s}/closeup/*/*.jpg"):
            c = f.split("/")[-2]
            if c in ("none", "unsure"): continue
            items.append(dict(file=f, side=0, set="held " + s, cls=c))
    return items

def gradients(g):
    gx = np.zeros_like(g); gy = np.zeros_like(g)
    gx[:, 1:-1] = g[:, 2:] - g[:, :-2]; gy[1:-1, :] = g[2:, :] - g[:-2, :]
    return gx, gy

def edge_angle(g):
    gx, gy = gradients(g); mag = np.hypot(gx, gy)
    ang = (np.degrees(np.arctan2(gy, gx)) % 90.0)
    w = mag.ravel(); a = ang.ravel(); keep = w > np.percentile(w, 85)
    hist, edges = np.histogram(a[keep], bins=90, range=(0, 90), weights=w[keep])
    hist = np.convolve(np.r_[hist[-2:], hist, hist[:2]], np.ones(5) / 5, "valid")
    th = edges[np.argmax(hist)] + 0.5
    return th if th <= 45 else th - 90          # degrees, in (-45, 45]

def otsu(v):
    hist, edges = np.histogram(v, bins=128); p = hist / hist.sum(); c = (edges[:-1] + edges[1:]) / 2
    w0 = np.cumsum(p); m = np.cumsum(p * c); mt = m[-1]
    s = (mt * w0 - m) ** 2 / (w0 * (1 - w0) + 1e-9)
    return c[np.argmax(s)]

def features(file):
    im = Image.open(file).convert("RGB").resize((224, 224))
    a = np.asarray(im).astype(np.float32)
    g = a.mean(2)
    th = edge_angle(g)
    border = np.concatenate([a[:6].reshape(-1, 3), a[-6:].reshape(-1, 3), a[:, :6].reshape(-1, 3), a[:, -6:].reshape(-1, 3)])
    bg = np.median(border, 0)
    im2 = im.rotate(th, resample=Image.BICUBIC, fillcolor=tuple(int(x) for x in bg))   # PIL: positive = counter-clockwise
    a = np.asarray(im2).astype(np.float32); g = a.mean(2)
    dist = np.linalg.norm(a - bg, axis=2)
    mask = dist > otsu(dist)
    rows = mask.mean(1); cols = mask.mean(0)
    ry = np.where(rows > 0.5 * rows.max())[0]; cx = np.where(cols > 0.5 * cols.max())[0]
    if len(ry) < 20 or len(cx) < 20: return None
    t, b, l, r = ry[0], ry[-1], cx[0], cx[-1]
    H, W = b - t + 1, r - l + 1
    face = g[t + int(.35 * H): t + int(.65 * H), l + int(.35 * W): l + int(.65 * W)]
    fmean, fstd = float(face.mean()), float(face.std()) + 1e-3
    out = []
    for side in range(4):
        # profile from the outline inwards, averaged along the side away from the middle (the number ring)
        if side == 0: strip = g[t:t + int(.45 * H), l:r + 1].T          # rows go inwards
        elif side == 2: strip = g[b - int(.45 * H) + 1:b + 1, l:r + 1][::-1].T
        elif side == 3: strip = g[t:b + 1, l:l + int(.45 * W)]
        else: strip = g[t:b + 1, r - int(.45 * W) + 1:r + 1][:, ::-1]
        if side == 0: mstrip = mask[t:t + int(.45 * H), l:r + 1].T
        elif side == 2: mstrip = mask[b - int(.45 * H) + 1:b + 1, l:r + 1][::-1].T
        elif side == 3: mstrip = mask[t:b + 1, l:l + int(.45 * W)]
        else: mstrip = mask[t:b + 1, r - int(.45 * W) + 1:r + 1][:, ::-1]
        n = strip.shape[0]; sel = np.r_[int(.1 * n):int(.3 * n), int(.7 * n):int(.9 * n)]
        prof = strip[sel].mean(0)                                         # mean grey at each depth from the outline
        mprof = mstrip[sel].mean(0)
        d = len(prof); size = d / .45
        o = int(np.argmax(mprof > .6)) if (mprof > .6).any() else 0        # the real outline: where it becomes chocolate
        o = min(o, int(.15 * size))
        band = prof[o + max(2, int(.03 * size)):o + int(.17 * size)]       # just inside the real outline, ~14% deep
        bandDiff = float(abs(band.mean() - fmean) / fstd)
        gp = np.abs(np.diff(prof))
        lo, hi = int(.12 * d / .45), int(.40 * d / .45)
        k = lo + int(np.argmax(gp[lo:hi])); edge = float(gp[k] / (np.median(gp) + 1e-3)); depth = k / d * .45
        out.append(dict(outline=o / size, bandDiff=bandDiff, edge=edge, depth=depth, band=float(band.mean() - fmean)))
    return dict(angle=float(th), box=[int(t), int(b), int(l), int(r)], face=fmean, sides=out)

RULES = {"edge*band": lambda x: x["edge"] * x["bandDiff"], "edge/4+band": lambda x: x["edge"] / 4 + x["bandDiff"]}

def report(res):
    res = [r for r in res if r["cls"] != "unlabelled"]
    groups = sorted({r["set"] for r in res})
    for name, f in RULES.items():
        print(f"\nrule {name}")
        for g in groups:
            S = [r for r in res if r["set"] == g]
            four = sum(int(np.argmax([f(x) for x in r["sides"]])) == r["side"] for r in S)
            tb = [r for r in S if r["side"] in (0, 2)]
            line = f"  {g:<22} four-way {four}/{len(S)}"
            if tb:
                dec = [(r, f(r["sides"][0]), f(r["sides"][2])) for r in tb]
                ok = sum((0 if a > b else 2) == r["side"] for r, a, b in dec)
                sure = [(r, a, b) for r, a, b in dec if max(a, b) >= 2 * min(a, b)]
                okS = sum((0 if a > b else 2) == r["side"] for r, a, b in sure)
                line += f" | top-vs-bottom {ok}/{len(tb)} | sure {okS}/{len(sure)}"
            print(line)

if __name__ == "__main__":
    items = sets(sys.argv[1:]); res = []
    for i, it in enumerate(items):
        f = features(it["file"])
        if f: res.append({**it, **f})
    json.dump(res, open(f"{OUT}/features.json", "w"))
    print(f"measured {len(res)} of {len(items)}")
    report(res)

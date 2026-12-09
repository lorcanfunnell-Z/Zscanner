#!/usr/bin/env python3
# The LOCKED TEST SET (9 Dec 2026, ambition handover Step 2.1): every held-back scan, listed once with its tags and a
# fingerprint (SHA-256) of each picture, in locked/manifest.json. Nothing in it is ever trained on or put in the gallery
# (training/sessions.json "heldBack" is what the trainers obey; "verify" checks both).
#
#   python3 tools/locked_set.py build      add any held-back session not yet in the manifest (existing entries are never rewritten)
#   python3 tools/locked_set.py verify     every picture is still there and unchanged; no locked file is in a training list or the gallery sources
#   python3 tools/locked_set.py shotlist   what the set covers and exactly which photos are missing -> docs/SHOT-LIST.md
#
# Two kinds of session: "open book" (their mistakes have been looked at to choose rules: test-4..15) and "sealed"
# (filed straight into the lock, scored but never inspected scan by scan before a change is frozen). New sessions are
# sealed by default; say so in locked/sessions-meta.json.
import hashlib, json, os, statistics, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "training"))
LOCK = os.path.join(ROOT, "locked"); MAN = os.path.join(LOCK, "manifest.json"); META = os.path.join(LOCK, "sessions-meta.json")
IDS = [str(i) for i in range(25)] + ["zdark", "zmilk", "zwhite"]
med = lambda xs: statistics.median(xs) if xs else None

def sha(path):
    h = hashlib.sha256()
    with open(path, "rb") as f: h.update(f.read())
    return h.hexdigest()

def scan_tags(e):
    """Tags worked out from what the phone logged for this scan (None = not logged in that build)."""
    tr = e.get("trace") or []
    light = med([f["light"] for f in tr if f.get("light") is not None]); tilt = med([f["tilt"] for f in tr if f.get("tilt") is not None])
    size = med([f["size"] for f in tr if f.get("size") is not None]); sharp = med([f["sharp"] for f in tr if f.get("sharp") is not None])
    return {
        "light": None if light is None else "dim" if light < 125 else "bright" if light > 175 else "normal", "light_value": light,
        "angle": None if tilt is None else "flat" if tilt < 10 else "tilted" if tilt < 25 else "steep", "tilt_deg": tilt,
        "distance": None if size is None else "far" if size < .25 else "close" if size > .45 else "normal", "box_size": size,
        "blur": None if sharp is None else "soft" if sharp < 80 else "sharp", "sharp_value": sharp,
        "glare": any((f.get("glare") or 0) > .03 for f in tr),
    }

def session_items(name, meta):
    from exam_report import sort_out
    d = os.path.join(ROOT, "tests", name); log = json.load(open(os.path.join(d, "test-log.json")))
    first = set()
    if any(r.get("examList") for r in log):
        positions, _, _ = sort_out([r for r in log if r.get("truth")])
        first = {p["attempts"][0]["n"] for p in positions.values()}
    out = []
    for e in log:
        t = e.get("truth")
        if t not in IDS and t != "none": continue
        close = os.path.join("tests", name, "closeup", t, f"scan{e['n']}.jpg"); cam = os.path.join("tests", name, "camera", t, f"scan{e['n']}.jpg")
        files = {k: {"path": p, "sha256": sha(os.path.join(ROOT, p))} for k, p in (("closeup", close), ("camera", cam)) if os.path.exists(os.path.join(ROOT, p))}
        if t != "none" and "closeup" not in files: continue
        out.append({"id": f"{name}#{e['n']}", "session": name, "n": e["n"], "truth": t, "kind": "nothing" if t == "none" else "chocolate",
                    "files": files, "has_trace": bool(e.get("trace")), "build": (e.get("build") or {}).get("version"),
                    "exam": {"list": e.get("examList"), "position": e.get("exam"), "first_attempt": e["n"] in first} if e.get("examList") else None,
                    "note": e.get("note") or "", "tags": {**scan_tags(e), **{k: meta.get(k) for k in ("place", "light_source", "pieces", "phone")}}})
    return out

def load():
    return json.load(open(MAN)) if os.path.exists(MAN) else {"about": "zScanner locked test set: never train on these, never put them in the gallery. Built by tools/locked_set.py.", "sessions": {}, "items": []}

def build():
    os.makedirs(LOCK, exist_ok=True)
    man = load(); meta = json.load(open(META)); held = json.load(open(os.path.join(ROOT, "training/sessions.json")))["heldBack"]
    for s in held:
        if s in man["sessions"]: continue
        m = meta.get(s) or {"sealed": True, "date": None}
        items = session_items(s, m); man["items"] += items
        man["sessions"][s] = {**m, "scans": len(items), "locked_on": __import__("datetime").date.today().isoformat()}
        print(f"locked {s}: {len(items)} scans ({sum(1 for i in items if i['kind'] == 'nothing')} Nothing) - {'sealed' if m.get('sealed') else 'open book'}")
    json.dump(man, open(MAN, "w"), indent=1); print(f"manifest: {len(man['items'])} scans in {len(man['sessions'])} sessions -> locked/manifest.json")

def verify(quiet=False):
    man = load(); bad = []
    for it in man["items"]:
        for k, f in it["files"].items():
            p = os.path.join(ROOT, f["path"])
            if not os.path.exists(p): bad.append(f"missing: {f['path']}")
            elif sha(p) != f["sha256"]: bad.append(f"changed: {f['path']}")
    held = set(json.load(open(os.path.join(ROOT, "training/sessions.json")))["heldBack"]); ses = json.load(open(os.path.join(ROOT, "training/sessions.json")))
    for s in man["sessions"]:
        if s not in held: bad.append(f"{s} is locked but no longer in training/sessions.json heldBack (the trainers would use it)")
        if s in ses.get("inGallery", []): bad.append(f"{s} is locked but listed as a gallery source")
    gal = os.path.join(ROOT, "app/model6/gallery.json")
    if os.path.exists(gal):
        for src in json.load(open(gal)).get("sources", []):
            if src.get("session") in man["sessions"]: bad.append(f"{src['session']} is locked but is a source of the live gallery")
    if not quiet or bad: print("locked set:", "OK -" if not bad else "PROBLEM -", f"{len(man['items'])} scans, {sum(len(i['files']) for i in man['items'])} pictures checked")
    for b in bad[:20]: print("  ", b)
    return not bad

AWKWARD = [("glare on the number", 28, "one per chocolate, a lamp or window reflecting off the top"),
           ("hard shadow across it", 28, "one per chocolate, direct sun or a close lamp from the side"),
           ("in the hand", 28, "one per chocolate, held in the fingers or on the palm"),
           ("in its place in the open box", 28, "one per chocolate, without taking it out"),
           ("two or more chocolates in view", 28, "one per chocolate as the one nearest the centre, a neighbour touching it"),
           ("bitten or broken", 14, "half the range, a clear bite or a snapped corner, number still partly there"),
           ("worn or melted number", 14, "half the range, rubbed with a thumb or warmed until the number softens"),
           ("candle or restaurant light", 28, "one per chocolate, warm and dim"),
           ("steep angle (about 45 degrees)", 28, "one per chocolate; a known limit - the right outcome is a hint or 'not certain', never a wrong answer"),
           ("far (arm's length)", 28, "one per chocolate"),
           ("another phone", 56, "one per chocolate on an Android, one on an older iPhone")]
NOTHING = [("empty desk or table", 5), ("the box: lid and side", 5), ("the white card and the QR card", 5), ("a hand", 3), ("a pen, keys, a coin", 5),
           ("another brand's chocolate", 10), ("a zChocolat wrapper or tray with no chocolate", 5), ("a macaron or other zChocolat product", 5)]

def shotlist():
    man = load(); ch = [i for i in man["items"] if i["kind"] == "chocolate"]; no = [i for i in man["items"] if i["kind"] == "nothing"]
    L = ["# zScanner: what the locked test set covers, and the shots still missing", "",
         f"Made by `python3 tools/locked_set.py shotlist` from `locked/manifest.json`. The set today: **{len(ch)} chocolate scans and {len(no)} Nothing shots** from {len(man['sessions'])} sessions "
         f"({sum(1 for s in man['sessions'].values() if s.get('sealed'))} sealed, the rest open book: their mistakes have already been studied).", "",
         "**How to shoot anything below:** admin page, Test log, label each scan, download the zip. One zip per sitting. Do not rescan a miss. Tell me the light, the surface and the phone; I file it sealed.", "",
         "## What it covers", "", "| tag | value | scans | chocolates covered (of 28) |", "|---|---|---|---|"]
    for tag in ("light", "angle", "distance", "blur", "place", "light_source", "pieces", "phone"):
        vals = {}
        for i in ch: vals.setdefault(i["tags"].get(tag) or "not recorded", []).append(i["truth"])
        for v, ts in sorted(vals.items(), key=lambda kv: -len(kv[1])): L.append(f"| {tag.replace('_', ' ')} | {v} | {len(ts)} | {len(set(ts))} |")
    L += ["", "## Scans per chocolate", "", "| chocolate | scans | dim | tilted or steep | far |", "|---|---|---|---|---|"]
    for k in IDS:
        xs = [i for i in ch if i["truth"] == k]
        L.append(f"| {k} | {len(xs)} | {sum(1 for i in xs if i['tags'].get('light') == 'dim')} | {sum(1 for i in xs if i['tags'].get('angle') in ('tilted', 'steep'))} | {sum(1 for i in xs if i['tags'].get('distance') == 'far')} |")
    L += ["", "## Shot list: missing today", "",
          "Nothing in the set is tagged with any of these, because no saved session shot them on purpose. Priority order.", "",
          "| # | what | shots | how |", "|---|---|---|---|",
          "| 1 | **A sealed ordinary sitting** (Exam list 2 on the live build) | 112 + 8 | the first scans no rule has ever been tuned on |",
          "| 2 | **Dim evening light**, all 28, twice | 56 | one lamp on the far side of the room; the 30 Nov sitting shows this is where milk reads as dark |",
          "| 3 | **Daylight by a window**, all 28 | 28 | no direct sun |",
          "| 4 | **Direct sun**, all 28 | 28 | test-12's condition, on the fresh pieces |"]
    n = 5
    for what, shots, how in AWKWARD: L.append(f"| {n} | {what} | {shots} | {how} |"); n += 1
    L += ["", f"## Nothing shots: {len(no)} in the set, at least 43 wanted", "", "| what to point at | shots |", "|---|---|"] + [f"| {w} | {s} |" for w, s in NOTHING]
    L += ["", "## Surfaces", "", "Spread every sitting over at least two of: light wood, dark wood, white card or plate, patterned cloth, a napkin. Say which in the session note.", ""]
    os.makedirs(os.path.join(ROOT, "docs"), exist_ok=True); open(os.path.join(ROOT, "docs/SHOT-LIST.md"), "w").write("\n".join(L))
    print("wrote docs/SHOT-LIST.md")

if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "verify"
    if cmd == "build": build()
    elif cmd == "shotlist": shotlist()
    else: sys.exit(0 if verify() else 1)

#!/usr/bin/env python3
"""Decision rules that use the digit reader (training/train_digits.js), written down BEFORE its first score so none is
chosen by looking at the locked set (9 Dec 2026). Reads a photo-track raw.json made with DIGITS=<model.json> and
writes one results file per rule for tools/score.py:
    python3 training/digit_rules.py experiments/contenders/<photo-track name>
      -> <that folder>/results-digits.json          a. the digit reader alone, 65% sure and 30 points clear (shell picks which Z)
         .../results-print+digits.json              the chocoprint and the digit reader name the same mark
         .../results-live+digitveto.json            the live single-photo rule, kept only when the digit reader names the same mark
         .../results-anytwo.json                    any two of reader, chocoprint, digit reader name the same mark
"""
import json, os, sys
D = sys.argv[1].rstrip("/"); raw = json.load(open(os.path.join(D, "raw.json"))); IDS = raw["ids"]; base = os.path.basename(D)
zk = lambda k: "z" if k.startswith("z") else k
SH = ["dark", "milk", "white", "milkwhite"]

def top(v):
    o = sorted(range(len(v)), key=lambda i: -v[i]); return IDS[o[0]], v[o[0]], v[o[0]] - v[o[1]]

def marks(v):                      # per mark, the three Z counted once
    m = {}
    for k, x in zip(IDS, v): m[zk(k)] = max(m.get(zk(k), 0), x)
    s = sum(m.values()) or 1; o = sorted(m.items(), key=lambda t: -t[1]); return o[0][0], o[0][1] / s, (o[0][1] - o[1][1]) / s

def which(mark, r):                # a mark back to a chocolate: for Z the reader's likeliest of the three
    if mark != "z": return mark
    z = [(r["m4"][i], k) for i, k in enumerate(IDS) if k.startswith("z")]; return max(z)[1]

def live(r):
    b = [a * p for a, p in zip(r["m4"], r["pp"])]; s = sum(b) or 1; t = top([x / s for x in b])
    return t[0] if (zk(top(r["m4"])[0]) == zk(top(r["pp"])[0]) or t[1] >= .99) else None

def digits(r):
    m, p, g = marks(r["pd"]); return which(m, r) if (p >= .65 and g >= .3) else None

def print_digits(r):
    m = marks(r["pd"])[0]; return which(m, r) if zk(top(r["pp"])[0]) == m else None

def live_veto(r):
    a = live(r); return a if a and zk(a) == marks(r["pd"])[0] else None

def anytwo(r):
    v = [zk(top(r["m4"])[0]), zk(top(r["pp"])[0]), marks(r["pd"])[0]]
    for m in v:
        if v.count(m) >= 2: return which(m, r)
    return None

RULES = {"digits": ("a. number reading, new: a digit reader (tens: none/1/2, units: 0-9 or Z) alone, 65% sure and 30 points clear", digits),
         "print+digits": ("the chocoprint and the digit reader name the same mark (the reader only picks which Z)", print_digits),
         "live+digitveto": ("the live single-photo rule, kept only when the digit reader names the same mark", live_veto),
         "anytwo": ("d. voting: any two of reader, chocoprint and digit reader name the same mark", anytwo)}
if not all("pd" in r for r in raw["rows"].values()): sys.exit("this raw.json has no digit-reader scores: rerun photo_track.js with DIGITS=<model.json>")
for key, (how, fn) in RULES.items():
    res = {k: {"said": fn(r), "ms": None} for k, r in raw["rows"].items()}
    json.dump({"name": f"{base}-{key}", "track": "photo", "how": how + f" ({raw['model']})", "results": res}, open(os.path.join(D, f"results-{key}.json"), "w"))
    print(f"{key}: {sum(1 for v in res.values() if v['said'])} answered -> {D}/results-{key}.json")

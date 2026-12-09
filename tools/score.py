#!/usr/bin/env python3
# ONE COMMAND THAT SCORES ANY RECOGNISER on the locked test set (9 Dec 2026, ambition handover Step 2.2 and 2.3).
#
#   python3 tools/score.py list                      the recognisers it knows by name
#   python3 tools/score.py <recogniser> [--note "why"] [--dry]
#                                                    score it, print the report, record the run in the scoreboard
#   python3 tools/score.py compare <A> <B>           the verdict between two (scan by scan, exact McNemar test)
#   python3 tools/score.py board                     rewrite SCOREBOARD.md from locked/scoreboard.jsonl
#   ... --only test-6,test-7                         some sessions only (printed, never recorded)
#
# A recogniser is anything that says, for each locked scan, a chocolate or nothing. Two ways to give one:
#   * a built-in name (see "list"): decisions replayed from the frames the PHONE logged during the scan, so the
#     time to answer is the phone browser's own clock ("scan track");
#   * a results file: {"name", "track": "scan" | "photo", "how", "results": {"test-14#12": {"said": "19" or null, "ms": 2300 or null}}}
#     - what any new model or idea writes (training/photo_track.js writes one from the saved close-ups: "photo track",
#     one picture per scan, so its answer rate is not comparable with the scan track's).
# A scan the recogniser does not mention counts as not answered. Nothing shots: any answer is wrong.
# Runs are kept in locked/runs/<name>.json (scan by scan), one line per run in locked/scoreboard.jsonl, and the
# readable table in SCOREBOARD.md.
import datetime, json, os, statistics, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "training"))
import trace_replay as tr
import scorecard as sc
LOCK = os.path.join(ROOT, "locked"); RUNS = os.path.join(LOCK, "runs"); BOARD = os.path.join(LOCK, "scoreboard.jsonl")
META = tr.META; shell_of = META["shellOf"]
name_of = lambda k: "Nothing" if k == "none" else k if str(k).startswith("z") else f"N°{k}"

def manifest(): return json.load(open(os.path.join(LOCK, "manifest.json")))

# ---------- built-in recognisers: replayed from the phone's own frames ----------
_logs = {}
def log_of(session):
    if session not in _logs: _logs[session] = {r["n"]: r for r in json.load(open(os.path.join(ROOT, "tests", session, "test-log.json")))}
    return _logs[session]

def rows_of(man):   # every locked scan that has frames, with its id attached
    out = []
    for it in man["items"]:
        r = log_of(it["session"]).get(it["n"])
        if r and r.get("trace"): out.append((it["id"], r))
    return out

def by_rule(rule):
    def f(man):
        pairs = rows_of(man); res = tr.run(rule, detail=True, L=[r for _, r in pairs])
        return {i: {"said": said, "ms": at} for (i, _), (_, said, at) in zip(pairs, res)}
    return f

def steady(key, share=.8, min_frames=3):
    """One signal on its own, over exactly the frames the phone used for this scan (the phone stops logging when it
    answers, so nothing longer exists): answer what the signal said on at least four frames in five, otherwise no answer.
    The same test for each signal, fixed in advance and not tuned, so the parts can be compared with each other.
    The time is when the phone stopped, since the signal is judged over the whole of it."""
    def f(man):
        out = {}
        for i, r in rows_of(man):
            ks = [key(fr) for fr in r["trace"]]; c = {}
            for k in ks:
                if k: c[k] = c.get(k, 0) + 1
            top = max(c, key=c.get) if c else None
            ok = top and len(ks) >= min_frames and c[top] / len(ks) >= share
            out[i] = {"said": top if ok else None, "ms": r["trace"][-1]["t"] - r["trace"][0]["t"] if ok else None}
        return out
    return f

def k_reader(f): return f.get("m4top")
def k_print(f):   # the chocoprint names a mark; the three Z chocolates share one, so the shell reading picks which Z
    p = f.get("pmark")
    if p == "z": return {"dark": "zdark", "milk": "zmilk", "white": "zwhite"}.get(f.get("shell"))
    return p
def k_shell_first(f):   # the shell decides which chocolates are possible; the chocoprint may only name one of those
    k = k_print(f); s = f.get("shell")
    if not k or not s: return None
    want = shell_of.get(k)
    return k if want == s or (want == "milkwhite" and s in ("milk", "white", "milkwhite")) else None

BUILTIN = {
    "live-rule-v68": ("scan", "d. Combined, as the phone decides since scanner-v68: reader and chocoprint agree over the hold, late answer at the stop, shell checked only when the runner-up's shell differs", by_rule({**tr.LIVE, "late": .6, "shellneeded": 1})),
    "live-v68+mark-check": ("scan", "d+. The live rule plus 'is there a mark at all?': no answer unless the chocoprint's best match is clear of its runner-up by 0.02 (median over the hold). A blank or unmarked thing matches every chocolate almost equally (gap 0.002-0.012 on all 13 Nothing shots; real scans answered today sit above 0.03). Threshold picked on test-14's Nothing shots, confirmed on test-15's. Only sessions from scanner-v59 on log the gap; older scans are left as they were", by_rule({**tr.LIVE, "late": .6, "shellneeded": 1, "mingap": .02})),
    "live-rule-v67": ("scan", "d. Combined, as scanner-v66/67 decided: the same without the 'shell only when needed' rule", by_rule({**tr.LIVE, "late": .6})),
    "live-rule-v65": ("scan", "d. Combined, rule E with the 5 s stop and no late answer (scanner-v60 to v65)", by_rule(tr.LIVE)),
    "reader-alone": ("scan", "a. Number reading alone: the reader's own answer when it said the same on at least four frames in five of the scan", steady(k_reader)),
    "chocoprint-alone": ("scan", "b. Look matching alone: the chocoprint's closest gallery match when it said the same on at least four frames in five (the shell reading only picks which Z)", steady(k_print)),
    "shell-first": ("scan", "c. Shell first: the shell reading decides which chocolates are possible, the chocoprint names one of those, on at least four frames in five", steady(k_shell_first)),
}

def resolve(arg, man):
    """-> (name, track, how, {id: {"said", "ms"}})"""
    if arg in BUILTIN: track, how, fn = BUILTIN[arg]; return arg, track, how, fn(man)
    p = arg if os.path.isfile(arg) else os.path.join(RUNS, arg + ".json")
    if os.path.isfile(p):
        d = json.load(open(p)); res = d["results"]
        return d["name"], d.get("track", "photo"), d.get("how", ""), {k: ({"said": v.get("said"), "ms": v.get("ms")} if isinstance(v, dict) else {"said": v, "ms": None}) for k, v in res.items()}
    sys.exit(f"'{arg}' is not a built-in recogniser ({', '.join(BUILTIN)}), a results file or a recorded run")

# ---------- scoring ----------
def outcomes(man, res):
    out = []
    for it in man["items"]:
        r = res.get(it["id"]) or {}; said = r.get("said") or None
        if it["kind"] == "nothing": o = "answered" if said else "held"
        else: o = "none" if not said else "right" if said == it["truth"] else "wrong"
        out.append({"id": it["id"], "session": it["session"], "truth": it["truth"], "kind": it["kind"], "said": said, "ms": r.get("ms"), "outcome": o, "tags": it["tags"]})
    return out

def tally(xs):
    n = len(xs); r = sum(1 for x in xs if x["outcome"] == "right"); w = sum(1 for x in xs if x["outcome"] == "wrong"); a = r + w
    lo, hi = sc.wilson(w, a) if a else (0, 1)
    return {"scans": n, "answered": a, "right": r, "wrong": w, "answer_rate": round(100 * a / n, 1) if n else None,
            "wrong_per_100": round(100 * w / a, 1) if a else None, "range": [round(100 * lo, 1), round(100 * hi, 1)] if a else None}

def line(label, t):
    if not t["scans"]: return None
    wr = f"{t['wrong_per_100']:5.1f} ({t['range'][0]:.1f}-{t['range'][1]:.1f})" if t["answered"] else "    -"
    return f"  {label:34s}{t['scans']:5d} scans  answered {t['answered']:4d} ({t['answer_rate']:5.1f}%)  right {t['right']:4d}  wrong {t['wrong']:3d}  wrong per 100 answered {wr}"

def summarise(name, track, how, outs):
    ch = [o for o in outs if o["kind"] == "chocolate"]; no = [o for o in outs if o["kind"] == "nothing"]
    t = tally(ch); times = sorted(o["ms"] for o in ch if o["outcome"] == "right" and o["ms"] is not None)
    t.update({"name": name, "track": track, "how": how, "nothing": len(no), "nothing_answered": sum(1 for o in no if o["outcome"] == "answered"),
              "median_s": round(statistics.median(times) / 1000, 2) if times else None, "p90_s": round(times[int(.9 * (len(times) - 1))] / 1000, 2) if times else None})
    return t

def report(name, track, how, outs):
    ch = [o for o in outs if o["kind"] == "chocolate"]; t = summarise(name, track, how, outs)
    print(f"\n{name}  [{track} track]\n  {how}\n")
    print(line("ALL CHOCOLATE SCANS", t))
    print(f"  Nothing shots: {t['nothing_answered']} of {t['nothing']} answered (any answer is wrong)")
    if t["median_s"] is not None: print(f"  time to a right answer, on the phone's own clock from the first usable frame: median {t['median_s']} s, nine in ten within {t['p90_s']} s")
    else: print("  time to answer: one picture per scan, so no scan time; the phone's speed per frame comes from the admin Speed test")
    print("\n  by session:")
    for s in sorted({o["session"] for o in ch}, key=lambda s: int(s.split("-")[1])): print(line(s, tally([o for o in ch if o["session"] == s])))
    for tag in ("light", "angle", "distance", "pieces"):
        vals = sorted({o["tags"].get(tag) or "not recorded" for o in ch})
        if len(vals) < 2: continue
        print(f"\n  by {tag}:")
        for v in vals: print(line(v, tally([o for o in ch if (o["tags"].get(tag) or "not recorded") == v])))
    print("\n  per chocolate (right / wrong / not answered):")
    ids = [str(i) for i in range(25)] + ["zdark", "zmilk", "zwhite"]; cells = []
    for k in ids:
        xs = [o for o in ch if o["truth"] == k]; cells.append(f"{name_of(k):>7s} {sum(1 for x in xs if x['outcome'] == 'right'):2d}/{sum(1 for x in xs if x['outcome'] == 'wrong'):2d}/{sum(1 for x in xs if x['outcome'] == 'none'):2d}")
    for i in range(0, len(cells), 4): print("   " + "   ".join(cells[i:i + 4]))
    conf = {}
    for o in outs:
        if o["outcome"] in ("wrong", "answered"): conf[(o["truth"], o["said"])] = conf.get((o["truth"], o["said"]), 0) + 1
    print("\n  confused: " + (", ".join(f"{name_of(a)} -> {name_of(b)}" + (f" x{n}" if n > 1 else "") for (a, b), n in sorted(conf.items(), key=lambda kv: -kv[1])) or "nothing"))
    return t

def git_head():
    try: return subprocess.check_output(["git", "-C", ROOT, "rev-parse", "--short", "HEAD"], text=True).strip()
    except Exception: return None

def record(t, outs, note):
    os.makedirs(RUNS, exist_ok=True)
    json.dump({"name": t["name"], "track": t["track"], "how": t["how"], "results": {o["id"]: {"said": o["said"], "ms": o["ms"]} for o in outs}}, open(os.path.join(RUNS, t["name"] + ".json"), "w"))
    row = {"date": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"), **{k: t[k] for k in ("name", "track", "scans", "answered", "right", "wrong", "answer_rate", "wrong_per_100", "range", "nothing", "nothing_answered", "median_s", "p90_s", "how")},
           "locked_scans": len(outs), "commit": git_head(), "note": note or ""}
    with open(BOARD, "a") as f: f.write(json.dumps(row) + "\n")
    board()

def board():
    rows = [json.loads(l) for l in open(BOARD)] if os.path.exists(BOARD) else []
    champ = json.load(open(os.path.join(LOCK, "champion.json"))) if os.path.exists(os.path.join(LOCK, "champion.json")) else {}
    latest = {}
    for r in rows: latest[r["name"]] = r
    fmt = lambda r: (f"| {'**' + r['name'] + '**' if r['name'] in champ.get('names', []) else r['name']} | {r['answered']}/{r['scans']} ({r['answer_rate']}%) | {r['right']} | {r['wrong']} | "
                     f"{'-' if r['wrong_per_100'] is None else str(r['wrong_per_100']) + ' (' + str(r['range'][0]) + '-' + str(r['range'][1]) + ')'} | {r['nothing_answered']}/{r['nothing']} | "
                     f"{'-' if r['median_s'] is None else str(r['median_s']) + ' s / ' + str(r['p90_s']) + ' s'} | {r['date'][:10]} |")
    L = ["# zScanner scoreboard", "",
         "Every recogniser scored on the locked test set (`locked/manifest.json`) with `python3 tools/score.py <name>`. Written by that command: do not edit by hand.",
         "", "**Targets:** at most 1 wrong per 100 answered (stretch 1 per 1,000); answer rate as high as possible (stretch 95%); under 3 s (stretch 1 s).",
         "", "**In bold: the champion** - what the client page runs. Nothing replaces it without beating it here (`python3 tools/gate.py`) and Lorcan's go.", ""]
    for track, title, blurb in (("scan", "Whole scans, replayed from the phone's own frames", "The decision replayed frame by frame from what the phone logged during each scan, so the times are the phone browser's. The models are the ones that ran on the day."),
                               ("photo", "One picture per scan, through the models on the laptop", "Each scan's saved close-up through a model folder. This is the only way to score a NEW model on old scans. One frame instead of a whole hold, so fewer answers than a real scan: compare within this table only.")):
        rs = sorted((r for r in latest.values() if r["track"] == track), key=lambda r: (r["wrong_per_100"] if r["wrong_per_100"] is not None else 999, -(r["answer_rate"] or 0)))
        if not rs: continue
        L += [f"## {title}", "", blurb, "", "| recogniser | answered | right | wrong | wrong per 100 answered (95% range) | Nothing shots answered | right answer: median / nine in ten | last run |", "|---|---|---|---|---|---|---|---|"] + [fmt(r) for r in rs] + [""]
        L += ["What each one is:", ""] + [f"- **{r['name']}**: {r['how']}" + (f" _{r['note']}_" if r.get("note") else "") for r in rs] + [""]
    L += ["## Every run, oldest first", "", "| when | recogniser | track | answered | right | wrong | wrong per 100 | commit | note |", "|---|---|---|---|---|---|---|---|---|"]
    L += [f"| {r['date']} | {r['name']} | {r['track']} | {r['answered']}/{r['scans']} | {r['right']} | {r['wrong']} | {r['wrong_per_100']} | {r.get('commit') or ''} | {r.get('note') or ''} |" for r in rows] + [""]
    open(os.path.join(ROOT, "SCOREBOARD.md"), "w").write("\n".join(L))

def compare(a, b, man, quiet=False):
    na, ta, _, ra = resolve(a, man); nb, tb, _, rb = resolve(b, man)
    oa = [o for o in outcomes(man, ra) if o["kind"] == "chocolate"]; ob = [o for o in outcomes(man, rb) if o["kind"] == "chocolate"]
    v = sc.verdict_for(oa, ob); A, B = tally(oa), tally(ob)
    na_ = sum(1 for o in outcomes(man, ra) if o["outcome"] == "answered"); nb_ = sum(1 for o in outcomes(man, rb) if o["outcome"] == "answered")
    if not quiet:
        if ta != tb: print(f"NOTE: {na} is on the {ta} track and {nb} on the {tb} track - not a like-for-like comparison")
        print(f"before: {na:28s} answered {A['answered']}/{A['scans']}  right {A['right']}  wrong {A['wrong']}  Nothing answered {na_}")
        print(f"after:  {nb:28s} answered {B['answered']}/{B['scans']}  right {B['right']}  wrong {B['wrong']}  Nothing answered {nb_}")
        print(f"changed scans: newly wrong {v['nw']}, no longer wrong {v['wn']}, newly right {v['nr']}, no longer right {v['rn']}")
        for x, y in zip(oa, ob):
            if x["outcome"] != y["outcome"] and "wrong" in (x["outcome"], y["outcome"]): print(f"   {x['id']:14s} {name_of(x['truth']):>7s}: {x['outcome']}{' as ' + name_of(x['said']) if x['outcome'] == 'wrong' else ''} -> {y['outcome']}{' as ' + name_of(y['said']) if y['outcome'] == 'wrong' else ''}")
        print("VERDICT:", v["verdict"])
    return v, A, B, na_, nb_

if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]; note = sys.argv[sys.argv.index("--note") + 1] if "--note" in sys.argv else ""
    if "--note" in sys.argv: args = [a for a in args if a != note]
    man = manifest()
    if "--only" in sys.argv:   # --only test-6[,test-7]: look at some sessions only; never recorded (a part is not a score)
        only = sys.argv[sys.argv.index("--only") + 1].split(","); args = [a for a in args if a != ",".join(only)]
        man["items"] = [i for i in man["items"] if i["session"] in only]; sys.argv.append("--dry")
    if not args or args[0] == "list":
        for k, (track, how, _) in BUILTIN.items(): print(f"{k:20s} [{track}] {how}")
        print("recorded runs:", ", ".join(sorted(f[:-5] for f in os.listdir(RUNS))) if os.path.isdir(RUNS) else "none")
    elif args[0] == "board": board(); print("wrote SCOREBOARD.md")
    elif args[0] == "compare": compare(args[1], args[2], man)
    else:
        name, track, how, res = resolve(args[0], man); outs = outcomes(man, res); t = report(name, track, how, outs)
        if "--dry" not in sys.argv: record(t, outs, note); print("\nrecorded in locked/scoreboard.jsonl and SCOREBOARD.md")

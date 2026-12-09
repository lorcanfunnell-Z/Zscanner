#!/usr/bin/env python3
# THE OVERNIGHT LOOP (9 Dec 2026, ambition handover Step 4.2): train, score, study the failures, aim the next round at
# them, repeat until the score stops improving - unattended - and leave a morning report.
#
#   python3 tools/overnight.py [--rounds 4] [--epochs 3] [--steps 120] [--name print-night]
#   (start it and leave the laptop plugged in and open; it keeps the Mac awake by itself)
#
# What one night does, for the chocoprint (the fingerprint model):
#   1. checks the locked test set is intact and the live model is the approved champion;
#   2. takes a PRACTICE score of the live model (training/dev_score.js: fresh photos it never trains on, matched
#      against references from another batch) - the locked set is NOT used to choose anything;
#   3. each round: trains on from the best model so far (training/train_print_real.js), takes the practice score,
#      lists which chocolates were confused with which, and gives those pairs extra weight in the next round;
#   4. stops when a round does not beat the best practice score (or after --rounds);
#   5. builds the best round into a complete model folder and puts it through the gate ONCE (tools/gate.py try);
#   6. writes docs/MORNING-REPORT.md. It never touches app/ and never promotes anything: that needs Lorcan's go.
import datetime, json, os, shutil, subprocess, sys, time
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
arg = lambda k, d: type(d)(sys.argv[sys.argv.index(k) + 1]) if k in sys.argv else d
ROUNDS, EPOCHS, STEPS, NAME = arg("--rounds", 4), arg("--epochs", 3), arg("--steps", 120), arg("--name", "print-night")
OUT = os.path.join(ROOT, "experiments/contenders", NAME); os.makedirs(OUT, exist_ok=True)
ENV = {**os.environ, "PATH": os.path.expanduser("~/.local/node20/bin") + ":" + os.environ.get("PATH", ""), "ROT_CACHE": "experiments/contenders/print-real/rot-cache.json"}
LOG = open(os.path.join(OUT, "night.log"), "a")
def say(*a):
    line = f"[{datetime.datetime.now():%H:%M}] " + " ".join(str(x) for x in a); print(line, flush=True); LOG.write(line + "\n"); LOG.flush()
def run(cmd, env=None, check=True):
    r = subprocess.run(cmd, cwd=ROOT, env={**ENV, **(env or {})}, capture_output=True, text=True)
    LOG.write(r.stdout[-4000:] + r.stderr[-2000:] + "\n"); LOG.flush()
    if check and r.returncode: raise RuntimeError(f"{' '.join(cmd)} failed:\n{(r.stdout + r.stderr)[-800:]}")
    return r
def practice(model_dir, tag):
    f = os.path.join(OUT, f"practice-{tag}.json"); run(["node", "training/dev_score.js"], {"PRINT": model_dir, "OUT": f}); return json.load(open(f))
better = lambda a, b: (a["right"], a["clear_right"]) > (b["right"], b["clear_right"])

def main():
    t0 = time.time(); report = {"started": f"{datetime.datetime.now():%Y-%m-%d %H:%M}", "rounds": [], "name": NAME}
    if subprocess.run([sys.executable, "tools/locked_set.py", "verify"], cwd=ROOT).returncode: sys.exit("the locked set is not intact: stopping before anything is trained")
    if subprocess.run([sys.executable, "tools/gate.py", "check"], cwd=ROOT).returncode: sys.exit("the live model is not the approved champion: stopping")
    base = practice("app/model6/print", "live"); best, best_dir, pairs = base, "app/model6/print", None
    say(f"practice score of the live model: {base['right']}/{base['asked']} (clear and right {base['clear_right']})"); report["live"] = base
    for r in range(1, ROUNDS + 1):
        d = os.path.join("experiments/contenders", NAME, f"round-{r}"); env = {"OUT": d, "INIT": best_dir, "DEV_WAY": "slope-right", "EPOCHS": str(EPOCHS), "STEPS": str(STEPS)}
        if pairs: env["EXTRA_PAIRS"] = pairs
        say(f"round {r}: training from {best_dir}" + (f", aimed at {len(json.load(open(os.path.join(ROOT, pairs))))} confused pairs" if pairs else "")); t = time.time()
        run(["node", "training/train_print_real.js"], env)
        p = practice(os.path.join(d, "print"), f"round-{r}"); p["minutes"] = round((time.time() - t) / 60); report["rounds"].append({"round": r, **p})
        say(f"round {r}: practice score {p['right']}/{p['asked']} (clear and right {p['clear_right']}) in {p['minutes']} min; confused: " + ", ".join(f"{k} x{n}" for k, n in p["confusions"][:8]))
        if not better(p, best): say(f"round {r} did not beat the best so far ({best['right']}/{best['asked']}): stopping"); break
        best, best_dir = p, os.path.join(d, "print")
        pairs = os.path.join("experiments/contenders", NAME, f"pairs-after-round-{r}.json")   # study the failures: each confused pair gets extra weight next round
        json.dump([[k.split(">")[0], k.split(">")[1], 2 + n] for k, n in p["confusions"]], open(os.path.join(ROOT, pairs), "w"))
    report["best"] = best_dir
    if best_dir != "app/model6/print":
        cand = os.path.join(OUT, "model"); shutil.rmtree(cand, ignore_errors=True); os.makedirs(cand)
        for part in ("finder", "reader", "quarter"): shutil.copytree(os.path.join(ROOT, "app/model6", part), os.path.join(cand, part), ignore=shutil.ignore_patterns(".*"))
        shutil.copytree(os.path.join(ROOT, best_dir), os.path.join(cand, "print")); shutil.copy(os.path.join(ROOT, "app/model6/meta.json"), cand)
        run(["node", "training/print_gallery.js"], {"PRINT": best_dir, "OUT": os.path.join(cand, "gallery.json"), "FRESH": "all"})
        say("the best round goes through the gate (the only use of the locked set tonight)")
        g = run([sys.executable, "tools/gate.py", "try", cand, "photo-" + NAME], check=False)
        report["gate"] = [l for l in g.stdout.splitlines() if l.startswith(("before:", "after:", "changed scans", "VERDICT", "GATE"))]
        for l in report["gate"]: say(l)
    else: say("no round beat the live model on the practice set: nothing was put through the gate"); report["gate"] = []
    report["hours"] = round((time.time() - t0) / 3600, 1); json.dump(report, open(os.path.join(OUT, "report.json"), "w"), indent=1)
    L = [f"# Morning report: the overnight loop of {report['started']}", "", f"Written by `tools/overnight.py` after {report['hours']} hours. Nothing in the scanner changed: a model only reaches the client page with your go.", "",
         "## What it did", "", f"- Practice score of the live fingerprint model: **{base['right']} of {base['asked']}** fresh photos matched to the right chocolate (a practice set the training never sees; the locked test set was not used to choose anything)."]
    for x in report["rounds"]: L.append(f"- Round {x['round']} ({x['minutes']} min of training): **{x['right']} of {x['asked']}**" + (" - the best so far" if os.path.join('experiments/contenders', NAME, f'round-{x["round"]}', 'print') == best_dir else " - no better, so the loop stopped") + (". Still confused: " + ", ".join(f"N°{k.replace('>', ' read as N°')} x{n}" for k, n in x["confusions"][:6]) if x["confusions"] else ""))
    L += ["", "## The gate (locked test set, used once)", ""] + ([f"    {l}" for l in report["gate"]] if report["gate"] else ["No round beat the live model on the practice set, so nothing went to the gate. The champion stays."])
    L += ["", "## What I need from you", "", "- If the gate says PASS: your go, then I put the model in (`python3 tools/gate.py promote --go \"...\"`).",
          "- Photos aimed at what is still confused above: see `docs/SHOT-LIST.md` (a sealed ordinary sitting and the dim-light sitting first).", "", f"Full log: `experiments/contenders/{NAME}/night.log`. Scoreboard: `SCOREBOARD.md`.", ""]
    open(os.path.join(ROOT, "docs/MORNING-REPORT.md"), "w").write("\n".join(L)); say("wrote docs/MORNING-REPORT.md")

if __name__ == "__main__":
    if "--awake" not in sys.argv and shutil.which("caffeinate"): sys.exit(subprocess.run(["caffeinate", "-i", sys.executable, os.path.abspath(__file__), *sys.argv[1:], "--awake"]).returncode)
    main()

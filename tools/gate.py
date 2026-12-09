#!/usr/bin/env python3
# THE GATE (9 Dec 2026, ambition handover Step 2.4): no model reaches the client page unless it beats the current one
# on the locked test set, and Lorcan has said go.
#
#   python3 tools/gate.py                  check: are the model files in app/model6 the approved champion? (instant;
#                                          run by tools/check.sh and by the commit hook whenever a model file changes)
#   python3 tools/gate.py try <folder> [name]
#                                          score a candidate model folder (laid out like app/model6) on every locked
#                                          close-up, compare it scan by scan with the champion, record the verdict
#   python3 tools/gate.py promote --go "Lorcan's words"
#                                          after the candidate's files are in app/model6: make it the champion. Refused
#                                          unless that exact set of files passed "try" and --go is given.
#   python3 tools/gate.py install          switch on the commit hook (tools/githooks/pre-commit) in this copy of the repo
#
# Pass = the scorecard's verdict is "real improvement". "Can't tell" is not a pass (it may be promoted only with
# --allow-cant-tell, when it answers no more wrong than the champion and is wanted for another reason - say which in --go).
# A real regression, or more Nothing shots answered, never passes.
import datetime, hashlib, json, os, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
LOCK = os.path.join(ROOT, "locked"); CHAMP = os.path.join(LOCK, "champion.json"); LOG = os.path.join(LOCK, "gate-log.jsonl")
LIVE = os.path.join(ROOT, "app/model6")
PARTS = ["finder", "reader", "quarter", "print"]

def model_hash(folder):
    """One fingerprint for everything the phone downloads as 'the model': the four networks, the gallery and meta.json."""
    h = hashlib.sha256(); files = ["gallery.json", "meta.json"]
    for p in PARTS:
        d = os.path.join(folder, p)
        files += [os.path.join(p, f) for f in sorted(os.listdir(d)) if not f.startswith(".")] if os.path.isdir(d) else []
    for rel in sorted(files):
        p = os.path.join(folder, rel)
        if not os.path.exists(p): continue
        h.update(rel.encode()); h.update(open(p, "rb").read())
    return h.hexdigest()[:16]

def champion(): return json.load(open(CHAMP))
def gate_log(): return [json.loads(l) for l in open(LOG)] if os.path.exists(LOG) else []

def check():
    c = champion(); h = model_hash(LIVE)
    if h == c.get("model_hash"):
        print(f"gate: ok - app/model6 is the approved champion ({c.get('model_version')}, fingerprint {h})"); return True
    print(f"gate: STOP - the model files in app/model6 (fingerprint {h}) are not the approved champion ({c.get('model_version')}, {c.get('model_hash')}).")
    passed = [g for g in gate_log() if g["hash"] == h and g["passed"]]
    print("  They passed the locked test set" + (f" on {passed[-1]['date']}" if passed else " - NO, they have not been through it: python3 tools/gate.py try app/model6") +
          ("; what is missing is Lorcan's go: python3 tools/gate.py promote --go \"...\"" if passed else ""))
    return False

def try_(folder, name=None):
    import score
    folder = os.path.abspath(folder); name = name or "photo-" + os.path.basename(os.path.dirname(folder) if os.path.basename(folder) == "model" else folder)
    env = {**os.environ, "MODEL": folder, "NAME": name, "PATH": os.path.expanduser("~/.local/node20/bin") + ":" + os.environ.get("PATH", "")}
    subprocess.run(["node", os.path.join(ROOT, "training/photo_track.js")], env=env, check=True, stdout=subprocess.DEVNULL)
    res = os.path.join(ROOT, "experiments/contenders", name, "results-live.json"); man = score.manifest()
    n, track, how, r = score.resolve(res, man); outs = score.outcomes(man, r); t = score.summarise(n, track, how, outs)
    champ_run = [x for x in champion()["names"] if x.startswith("photo-")][0]
    v, A, B, na, nb = score.compare(champ_run, res, man)
    ok_cant = B["wrong"] <= A["wrong"] and nb <= na and not v["verdict"].startswith("real regression")
    passed = v["verdict"].startswith("real improvement") and nb <= na
    h = model_hash(folder)
    score.record(t, outs, f"gate: {'PASS' if passed else 'no pass'} against {champ_run} - {v['verdict']}")
    with open(LOG, "a") as f:
        f.write(json.dumps({"date": datetime.date.today().isoformat(), "candidate": os.path.relpath(folder, ROOT), "name": name, "hash": h, "against": champ_run, "verdict": v["verdict"],
                            "before": {k: A[k] for k in ("answered", "right", "wrong")}, "after": {k: B[k] for k in ("answered", "right", "wrong")}, "nothing_before": na, "nothing_after": nb,
                            "passed": passed, "cant_tell_ok": ok_cant and not passed}) + "\n")
    print(f"\nGATE: {'PASS - this model beats the champion on the locked set. It still needs your go before it reaches the client page.' if passed else 'NO PASS - the champion stays.'}")
    return passed

def promote(go, allow_cant_tell):
    if not go: sys.exit("promote needs --go \"what Lorcan said\": nothing reaches the client page without his go")
    h = model_hash(LIVE); recs = [g for g in gate_log() if g["hash"] == h]
    former = [x for x in champion().get("history", []) if x.get("model_hash") == h]
    if former and not recs:   # a rollback to a model that was the champion before: allowed with Lorcan's go, no new gate run
        recs = [{"passed": True, "verdict": f"rollback to the former champion {former[-1].get('model_version')}", "name": [n for n in champion()["names"] if n.startswith("photo-")][0]}]
    if not recs: sys.exit(f"refused: the files in app/model6 (fingerprint {h}) have never been through the gate - python3 tools/gate.py try app/model6")
    g = recs[-1]
    if not (g["passed"] or (allow_cant_tell and g.get("cant_tell_ok"))): sys.exit(f"refused: these files did not pass the gate ({g['verdict']})")
    c = champion(); c.setdefault("history", []).append({k: c.get(k) for k in ("model_hash", "model_version", "since", "go")})
    ver = [l.split('"')[1] for l in open(os.path.join(ROOT, "app/sw.js")) if l.startswith("const MODEL_VERSION")][0]
    c.update({"model_hash": h, "model_version": ver, "since": datetime.date.today().isoformat(), "go": go, "names": [n for n in c["names"] if not n.startswith("photo-")] + [g["name"]]})
    json.dump(c, open(CHAMP, "w"), indent=1); print(f"champion is now {ver} (fingerprint {h}); verdict was: {g['verdict']}")

if __name__ == "__main__":
    a = sys.argv[1:]
    if not a or a[0] == "check": sys.exit(0 if check() else 1)
    elif a[0] == "try": sys.exit(0 if try_(a[1], a[2] if len(a) > 2 and not a[2].startswith("--") else None) else 2)
    elif a[0] == "promote": promote(a[a.index("--go") + 1] if "--go" in a else None, "--allow-cant-tell" in a)
    elif a[0] == "install":
        subprocess.run(["git", "-C", ROOT, "config", "core.hooksPath", "tools/githooks"], check=True); print("commit hook on: tools/githooks/pre-commit")
    elif a[0] == "hash": print(model_hash(a[1] if len(a) > 1 else LIVE))

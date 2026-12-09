#!/usr/bin/env python3
# Reruns every entry of IMPOSSIBLE.md (9 Dec 2026): each entry carries a "Retest command" line in backticks; this runs
# them one after another and prints what each says today, so a new model (or new photos) can be tried against every
# old dead end in one go.   python3 tools/impossible.py [number]     (--list shows the commands without running them)
import os, re, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
text = open(os.path.join(ROOT, "IMPOSSIBLE.md")).read()
entries = re.findall(r"^## (\d+)\. (.+?)\n(.*?)(?=^## \d+\. |\Z)", text, re.S | re.M)
want = [a for a in sys.argv[1:] if a.isdigit()]
for num, title, body in entries:
    if want and num not in want: continue
    m = re.search(r"\*\*Retest command:\*\* `(.+?)`", body); t = re.search(r"\*\*Target:\*\* (.+)", body)
    print(f"\n=== {num}. {title}\n    target: {t.group(1) if t else '?'}\n    command: {m.group(1) if m else 'none given'}")
    if not m or "--list" in sys.argv: continue
    env = {**os.environ, "PATH": os.path.expanduser("~/.local/node20/bin") + ":" + os.environ.get("PATH", "")}
    r = subprocess.run(m.group(1), shell=True, cwd=ROOT, env=env, capture_output=True, text=True)
    print("\n".join("    | " + l for l in (r.stdout + r.stderr).strip().splitlines()[-12:]))
if not entries: print("IMPOSSIBLE.md has no entries yet")

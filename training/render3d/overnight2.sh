#!/bin/bash
# The three 3D follow-ups (RULE-overnight2.txt), one job at a time; never touches app/. Started by Lorcan's word.
cd "$(dirname "$0")/../.."; export PATH="$HOME/.local/node20/bin:$PATH"
E=experiments/render3d; O=experiments/contenders/3d2; mkdir -p $O; R=$E/train.json
say() { echo "== $(date '+%H:%M') $*"; }
pyget() { python3 -c "import json,sys;d=json.load(open('$1'));print($2)"; }

say "1. WHICH WAY UP: A control"
[ -f $O/quarter-A/folds.json ] || env INIT=$E/quarter-init NOHELD=1 OUT=$O/quarter-A node training/train_quarter_real.js > $O/quarter-A.log 2>&1
say "1. WHICH WAY UP: B renders"
[ -f $O/quarter-B/folds.json ] || env INIT=$E/quarter-init NOHELD=1 RENDERS=$R OUT=$O/quarter-B node training/train_quarter_real.js > $O/quarter-B.log 2>&1
grep -A3 "both folds" $O/quarter-A.log $O/quarter-B.log
V=$(python3 training/render3d/paired.py $O/quarter-A/folds.json $O/quarter-B/folds.json eachA); OK=$?; say "1. verdict: $V"
S69A=$(pyget $O/quarter-A/folds.json "sum(d['tot']['newA']['per'].get(c,[0,0])[0] for c in ['6','9'])"); S69B=$(pyget $O/quarter-B/folds.json "sum(d['tot']['newA']['per'].get(c,[0,0])[0] for c in ['6','9'])")
say "1. N°6 + N°9: A $S69A, B $S69B"
if [ $OK -eq 0 ] && [ "$S69B" -ge "$S69A" ]; then
  say "1. PASS: C trained on everything, then the gate"
  [ -f $O/quarter-C/model/model.json ] || env INIT=$E/quarter-init FOLDS=0 RENDERS=$R OUT=$O/quarter-C node training/train_quarter_real.js > $O/quarter-C.log 2>&1
  M=$O/quarter-model; rm -rf $M; mkdir -p $M; for p in finder reader print meta.json gallery.json; do cp -R app/model6/$p $M/; done; cp -R $O/quarter-C/model $M/quarter
  python3 tools/gate.py try $M photo-quarter-3d > $O/quarter-gate.log 2>&1; tail -4 $O/quarter-gate.log
else say "1. STOP: renders do not pass for which way up"; fi

say "2. SHELL COLOUR: A control"
[ -f $O/shell-A/practice.json ] || env PRACTICE=1 OUT=$O/shell-A node training/train_shell_colour.js > $O/shell-A.log 2>&1
say "2. SHELL COLOUR: B renders"
[ -f $O/shell-B/practice.json ] || env PRACTICE=1 RENDERS=$R OUT=$O/shell-B node training/train_shell_colour.js > $O/shell-B.log 2>&1
grep -A12 "^practice" $O/shell-A.log $O/shell-B.log
V=$(python3 training/render3d/paired.py $O/shell-A/practice.json $O/shell-B/practice.json each); OK=$?; say "2. verdict: $V"
MA=$(grep -o "milk pieces [0-9]*" $O/shell-A.log | grep -o "[0-9]*$"); MB=$(grep -o "milk pieces [0-9]*" $O/shell-B.log | grep -o "[0-9]*$"); say "2. milk pieces: A $MA, B $MB"
if [ $OK -eq 0 ] && [ "$MB" -ge "$MA" ]; then
  say "2. PASS: the IMPOSSIBLE.md entry 2 check on the locked close-ups, once"
  env RENDERS=$R OUT=$O/shell-locked node training/train_shell_colour.js > $O/shell-locked.log 2>&1; grep -A12 "^session" $O/shell-locked.log
else say "2. STOP: renders do not pass for shell colour"; fi

say "3. FINDER: see-through renders"
[ $(ls $E/cutout 2>/dev/null | wc -l) -ge 1400 ] || RESUME=1 SAMPLES=32 /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P training/render3d/render.py -- $E/cutout $E/cutout.json 256 > $O/cutout-render.log 2>&1
say "3. renders: $(ls $E/cutout | wc -l)"
[ -f $E/composites/boxes.json ] || node training/render3d/composite_finder.js $E/cutout $E/cutout.json $E/composites 1500
export SESSIONS=test-9,test-10,test-11,test-12
say "3. FINDER: A control"
[ -f $O/finder-A.json ] || env OUT=$O/finder-A RESULT=$O/finder-A.json node training/train_finder.js > $O/finder-A.log 2>&1
say "3. FINDER: B composites"
[ -f $O/finder-B.json ] || env OUT=$O/finder-B CUTPASTE=$E/composites RESULT=$O/finder-B.json node training/train_finder.js > $O/finder-B.log 2>&1
for t in 0.2 0.3 0.4; do for m in A B; do echo "  overlap $t, $m: $(IOU_HIT=$t node training/eval_finder.js $O/finder-$m/finder/model.json 2>/dev/null | grep -E 'all (three|four)|together|photos:' | tr '\n' ' ')"; done; done
python3 - $O <<'PY'
import json, sys; O = sys.argv[1]; a, b = (json.load(open(f"{O}/finder-{m}.json")) for m in "AB")
mi = lambda r: sum(v["meanIou"] * v["n"] for v in r["wide"].values()) / max(1, sum(v["n"] for v in r["wide"].values()))
print(f"== finder at 0.3 overlap: A {a['on']}/{a['n']}, B {b['on']}/{b['n']} (B needs {a['on'] + 4}); mean overlap A {mi(a):.3f}, B {mi(b):.3f}; close-ups A {a['close']['onTarget']}/{a['close']['n']}, B {b['close']['onTarget']}/{b['close']['n']} (B needs {a['close']['onTarget'] - 2}) - check 0.2 and 0.4 above")
PY
say "done"

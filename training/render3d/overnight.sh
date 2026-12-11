#!/bin/bash
# The 3D test, steps 3-4, run unattended (10-11 Dec 2026). Follows RULE-training.txt; never touches app/.
cd "$(dirname "$0")/../.."; export PATH="$HOME/.local/node20/bin:$PATH"; O=experiments/contenders/print-3d; mkdir -p $O
INIT=models-archive/models-6.2.0/print
say() { echo "== $(date '+%H:%M') $*"; }
say "A control"; [ -f $O/control/print/model.json ] || env INIT=$INIT DEV_WAY=slope-right OUT=$O/control node training/train_print_real.js > $O/control.log 2>&1
say "renders: $(ls experiments/render3d/train | wc -l)"
say "B renders"; [ -f $O/renders/print/model.json ] || env INIT=$INIT DEV_WAY=slope-right RENDERS=experiments/render3d/train.json OUT=$O/renders node training/train_print_real.js > $O/renders.log 2>&1
for m in control renders; do say "practice $m"; PRINT=$O/$m/print DEV_WAY=slope-right OUT=$O/practice-$m.json node training/dev_score.js; done
A=$(python3 -c "import json;print(json.load(open('$O/practice-control.json'))['right'])"); B=$(python3 -c "import json;print(json.load(open('$O/practice-renders.json'))['right'])")
say "practice: control $A, renders $B (B goes on at A + 5 or more)"
if [ $B -lt $((A + 5)) ]; then say "STOP: renders give no gain on real photos"; exit 0; fi
say "C renders, trained on everything"; [ -f $O/all/print/model.json ] || env INIT=$INIT RENDERS=experiments/render3d/train.json OUT=$O/all node training/train_print_real.js > $O/all.log 2>&1
mkdir -p $O/model; for p in finder reader quarter meta.json; do cp -R app/model6/$p $O/model/; done; cp -R $O/all/print $O/model/print
PRINT=$O/all/print FRESH=all OUT=$O/model/gallery.json node training/print_gallery.js
say "gate"; python3 tools/gate.py try $O/model photo-print-3d
say "done"

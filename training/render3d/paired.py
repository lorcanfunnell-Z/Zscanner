#!/usr/bin/env python3
# Paired verdict for the 3D tests (11 Dec 2026): the same pictures judged by A (control) and B (with renders), one 0/1 each.
# Only pictures that change count; a two-sided sign test on them. Prints one line and exits 0 if B passes, 1 if not.
#   python3 training/render3d/paired.py <A.json> <B.json> <key of the 0/1 list>
import json, sys
from math import comb
a, b = (json.load(open(f))[sys.argv[3]] for f in sys.argv[1:3])
assert len(a) == len(b), "the two runs judged different pictures"
up = sum(1 for x, y in zip(a, b) if y > x); down = sum(1 for x, y in zip(a, b) if x > y); n = up + down
p = min(1.0, 2 * sum(comb(n, k) for k in range(max(up, down), n + 1)) / 2 ** n) if n else 1.0
ok = up > down and p < 0.05
print(f"A {sum(a)}/{len(a)}, B {sum(b)}/{len(b)}; changed {n}: B better on {up}, worse on {down}, p = {p:.4f} -> {'B PASSES' if ok else 'B does not pass'}")
sys.exit(0 if ok else 1)

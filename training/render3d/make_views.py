# The overnight render set (10 Dec 2026): 300 views per chocolate, varied the way real scans vary.
# Run from experiments/render3d (it reads ../../app/model6/meta.json and writes train.json there): python3 ../../training/render3d/make_views.py [N]
import json, random, math, sys
random.seed(20261210); N = int(sys.argv[1]) if len(sys.argv) > 1 else 300
shell = json.load(open('../../app/model6/meta.json'))['shellOf']
ids = [str(i) for i in range(25)] + ['zdark', 'zmilk', 'zwhite']
def kelvin(k):   # rough blackbody RGB for 2700-6500 K, normalised
    t = k / 100; r = 1 if t <= 66 else min(1, 1.29 * (t - 60) ** -0.133); g = min(1, (0.39 * math.log(t) - 0.63)) if t <= 66 else min(1, 1.13 * (t - 60) ** -0.0755)
    b = 1 if t >= 66 else (0 if t <= 19 else min(1, 0.543 * math.log(t - 10) - 1.196)); return [round(r, 3), round(g, 3), round(b, 3)]
BGS = [("card", (0.68, 0.66, 0.63), 0.85, 1.0), ("cream", (0.70, 0.64, 0.52), 0.8, 0.95), ("darkwood", (0.09, 0.055, 0.035), 0.5, 0.6),
       ("midwood", (0.32, 0.20, 0.11), 0.5, 0.7), ("napkin", (0.55, 0.55, 0.55), 0.9, 0.92), ("black", (0.03, 0.03, 0.03), 0.4, 1.0),
       ("marble", (0.72, 0.72, 0.74), 0.3, 0.85)]
V = []
for i in ids:
    num = 'Z' if i.startswith('z') else i; sh = shell[i]; fin = 'dark10' if i == '10' else {'milkwhite': 'milk'}.get(sh, sh)
    for k in range(N):
        bg, col, rough, gd = random.choice(BGS); j = lambda a, b: round(random.uniform(a, b), 3)
        tilt = round(min(50, abs(random.gauss(0, 18))), 1); spin = j(0, 360); elev = j(30, 85); world = j(0.15, 0.6); energy = round(9 * 2 ** random.uniform(-1, 1), 2); f = random.uniform(.8, 1.2)
        V.append({'id': i, 'num': num, 'finish': fin, 'tilt': tilt, 'spin': spin, 'rot': spin, 'light': j(0, 360), 'lightElev': elev,
                  'lightSize': round(10 ** random.uniform(-1.7, -0.5), 3), 'energy': energy, 'lightCol': kelvin(random.uniform(2700, 6500)),
                  'world': world, 'exposure': round(-2.6 - 0.5 * math.log2((energy / 9) * math.sin(math.radians(elev)) / math.sin(math.radians(55.7)) * 0.8 + world / 0.35 * 0.2) + random.uniform(-0.4, 0.4), 3), 'bg': bg, 'bgcol': [round(c * f, 3) for c in col], 'bgrough': rough,
                  'grainDark': gd, 'grainScale': j(1, 8), 'grainDistort': j(0, 10), 'sat': j(0.4, 0.85), 'val': j(0.85, 1.15), 'hue': j(-0.02, 0.02),
                  'bloom': j(0.03, 0.12) if random.random() < 0.15 else 0, 'bump': j(0.6, 1.5), 'dist': j(0.10, 0.14), 'file': f'{i}_{k:03d}.png'})
json.dump(V, open('train.json' if N == 300 else f'train{N}.json', 'w')); print(len(V))

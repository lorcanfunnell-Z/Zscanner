# The training computer (planned 18 Dec 2026)

When Lorcan is back in England, a gaming laptop will sit beside this Mac and do the heavy work (trainings, Blender
renders, the gate), so the Mac stays quick for his daily work. This is the plan for setting it up and what to run on it
first. Nothing here changes the scanner or the rules: the locked set, rules written before each test, `gate.py`, and
nothing reaching `app/` without Lorcan's go all apply there exactly as here.

## Before leaving France (on this Mac)

1. **Push everything** with GitHub Desktop (on 18 Dec, `main` was 10 commits ahead of GitHub). The other computer starts
   from GitHub, so anything not pushed will not be there.
2. **Pack the files that are not in the repo** onto a USB stick or cloud drive (about 2.5 GB in all):
   | What | Where on this Mac | Size | Why |
   |---|---|---|---|
   | Training photos | `training-photos/`, `training-photos-wide/`, `training-synth/` in the repo folder | ~480 MB | every trainer reads them |
   | Renders and contenders | `experiments/render3d/`, `experiments/contenders/` | ~1.3 GB | the 8,400 renders and the composites, so they need not be redone; the contender models |
   | Project folder | `~/Chocolate Scanner` | ~260 MB | session photos and designs not all in the repo |
   | 3D chocolate | `~/zChocolat 3D/sources/assets/chocolate/` (`chocolat_true_size.gltf`, `num/`, `pbr/`) | ~4 MB | Lorcan's OK given 18 Dec to copy it to the training computer; it still never goes into the repo |
   `node_modules/` is not copied: it is rebuilt there.

## Day one on the gaming laptop (about half a day, mostly waiting for installs)

The gaming laptop is probably Windows with an NVIDIA graphics card. The project's scripts are written for a Mac
(bash, `python3`, `/Applications/Blender.app`), so the plan is to run them inside **WSL** (Windows' built-in Linux,
free), which runs them unchanged and can use the NVIDIA card.

1. **Note the machine:** graphics card and its memory, main memory, Windows version. These decide everything below.
2. **Install:** the Claude desktop app and GitHub Desktop (on Windows); WSL with Ubuntu; inside it Git, Node 20,
   Python 3 with numpy and pillow; the latest NVIDIA driver on Windows; Blender on Windows.
3. **Get the project:** clone `lorcanfunnell-Z/Zscanner` inside WSL, `npm install`, put the copied folders back in
   their places, set `CHOC3D=` to wherever the 3D folder went (`training/render3d/render.py` reads it from there).
4. **Prove it is the same project:** `python3 tools/locked_set.py verify` (every locked picture present and
   unchanged), `python3 tools/gate.py install` (the commit hook), then `bash tools/check.sh` until it says
   ALL CHECKS PASSED. Until it does, nothing is trained there.
5. **Prove it gives the same answers:** rerun one small, known training and compare: the shell-colour control
   (`EPOCHS=40 node training/train_shell_colour.js` with the settings of `training/render3d/overnight2.sh` step 2 A)
   gave 845 of 1,152 on this Mac in about 3 minutes. Close to that (graphics cards are not perfectly repeatable) and
   much faster means the machine is ready.

## Things to settle there (each a small, separate job)

- **Training on the graphics card.** Today every trainer uses TensorFlow.js on the processor only. The graphics-card
  version (`@tensorflow/tfjs-node-gpu`) works on Linux, so inside WSL, but needs exact NVIDIA library versions; try it
  first. If it fights, the processor alone on a gaming laptop is still several times faster than this Mac with more
  memory; moving the heaviest trainer (the chocoprint) to Python is the bigger, later option.
- **Blender on the NVIDIA card.** `render.py` asks for Apple's `METAL` graphics; on the gaming laptop it must ask for
  `OPTIX` (or `CUDA`), a one-line change to make and check there. The 8,400 renders took about 4.5 hours here.
- **Two computers, one `main`.** Both work on `main` (Lorcan's rule). Only one computer changes the repo at a time:
  pull before starting, commit and push when done, then pull on the other one. Heavy outputs stay in `experiments/`,
  which is never committed.

## What to run on it, in order of the evidence (18 Dec)

What the 3D renders did so far (`docs/HISTORY.md`, 10-18 Dec): no help to the chocoprint (197 against 201 of 224) or
the which-way-up model (not significant); a big help to the shell-colour model on practice photos (845 to 1,015) and
to the finder on hard whole frames (7 to 26 of 45). Renders teach *where* the chocolate is and *what colour* it is;
they do not teach *which number*, because they are cleaner than real photos. More of the same renders will not change
that; more realistic ones might.

1. **Real photos, trained on faster.** Still the biggest lever: the fresh reference rounds took the locked set from 29
   wrong to 14, which no render has done. The new computer's first value is turning each new round of real photos
   (shot list, exam sittings, Nothing shots) into a fair-tested contender overnight, every time.
2. **Bigger runs of what renders already help:** the finder (more backgrounds, distances, Nothing photos) and shell
   colour (more kinds of light), with rules written first as in `training/render3d/RULE-overnight2.txt`.
3. **The realism test, then realistic renders.** First a cheap check: train a small model to tell renders from real
   photos. If it does so easily, the renders are still too clean to teach the chocoprint. Then make them look like phone
   pictures (phone grain, blur, JPEG, auto-exposure, bloom on older chocolates, pasted into real backgrounds, as the
   finder composites already are), rerun the realism test, and only then retry the chocoprint with renders.
4. **Steep angles** (IMPOSSIBLE.md entry 1): angled renders are ready to make, but can only be judged once there are
   real angled photos that are not in the locked set (the shot list's angle rows).

## The work loop (proposed 19 Dec, to discuss once the gaming laptop is set up, around 21 Dec)

Lorcan asked about Claude working in a loop until the scanner is what he wants, without waiting for approval at
each step. Proposed split, not yet agreed:
- **The loop does:** overnight trainings and tests with the rule written first, a morning report, commits. Possibly
  (Lorcan's decision) it updates the admin page on its own, so each phone test uses the latest best version.
- **Lorcan does:** a short routine (about 30 minutes once or twice a week) of the photos and phone sessions the morning
  report asks for, and a yes or no before anything reaches the client page.
- **It stops and waits when:** `docs/CLIENT-READY.md` is met and proven; nothing is left to try without new photos; or a
  step would break a guardrail (deleting photos, spending, NACROL, the client page).
- **Why it cannot finish alone:** new real photos and sealed phone sessions only come from Lorcan, and every big gain so
  far came from them; trying many versions against the locked set will eventually pass one by luck, so the loop needs a
  limit on locked-set use and sealed sessions as the real judge.
- **Open question for Lorcan:** may the admin page change between his phone tests without his go?

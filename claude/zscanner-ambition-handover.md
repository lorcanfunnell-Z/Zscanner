# zScanner: ambition handover

Save a copy of this at claude/zscanner-ambition-handover.md before you start.

## Why this handover is different
Until now I've asked for small upgrades, one at a time. This time, treat the goal
as if nothing is out of reach. Work as if you were a superintelligence and aim
for the most ambitious version you can prove with a check. Don't give me cautious
estimates based on how long people would take. If something can't be done today,
don't drop it quietly: log it in IMPOSSIBLE.md (format below) so we retry it when
new models come out.

## What zScanner is (the repo is the source of truth; tell me if this is out of date)
- A web app for people who receive a zChocolat gift. They point their phone
  camera at a chocolate, it recognises the number on top and tells them what
  they're eating. They reach it from the QR card in the box.
- The real purpose: turn gift recipients into zChocolat buyers.
- Chocolates and images come from zchocolat.com/z/51-flavors. Three chocolates
  carry the z logo instead of a number: dark, milk and white.
- Two pages: the client page (scanner only) and a passcode admin page with my
  test tools (test log, photo collection).

## North star
Any recipient, any phone, any lighting: point the camera, hold for about a
second, get the right answer. Never a tap to confirm.
- Wrong answers: at most 1 in 100. Stretch: 1 in 1,000.
- Answer rate: as high as possible at that wrong-answer rate. Stretch: 95%+.
- Time to answer: under 3 seconds. Stretch: under 1 second.
- Runs on the phone itself where possible, so it works on a weak signal.
Priority order, always: accuracy, then speed, then features.

## Step 1: audit first, change nothing
Go through the repo and mark every item in Steps 2 to 4 as: Already have /
Partly have / Missing. Give me the current model's numbers if they exist. Read
claude/zscanner-face-recognition-upgrade-prompt.md as part of this.
Then show me the plan as a checklist with predicted times and a short worth-it
verdict for each big piece, and wait for my go. After my go, run the whole plan
without stopping to ask, unless a guardrail is at stake.

## Step 2: build the checks first
Nothing else counts until these exist.
1. A locked test set: real photos never used for training. Every chocolate,
   tagged by lighting, place, phone, angle and distance. Include things that are
   not zChocolat chocolates and the awkward cases (glare, shadow, blur, in the
   hand, in the box, two chocolates in frame). Start from my saved test
   sessions. Give me a shot list of exactly which photos are missing so I can
   take them.
2. One command that scores any recogniser on that set and reports: wrong-answer
   rate, answer rate, time to answer (measured in a real phone browser, not only
   on the Mac), results per chocolate, and which chocolates get confused with
   which.
3. A scoreboard file in the repo: every run recorded with date and numbers.
4. A gate: no model reaches the client page unless it beats the current one on
   the locked set. It runs automatically on every model change.
5. Every wrong answer from my test sessions becomes new training material
   automatically. The locked set stays locked: never train on it.

## Step 3: compete instead of iterating
Build several different recognisers in parallel, each on its own branch, and
let the scoreboard pick the winner. At least:
a. Number reading: read the digits or the z, then apply the rules below.
b. Look matching (the face-recognition idea in the saved prompt): compare the
   whole chocolate against a reference gallery, so adding a new chocolate means
   adding photos, not retraining.
c. Shell first: decide the shell (dark, milk, white, mixed), then only consider
   chocolates that shell allows.
d. Combined: the approaches above voting together, across many frames gathered
   during the one-second hold.
e. A wild card: your own best idea that I haven't thought of.
Rules for all of them:
- No. 20 is the only milk-and-white shell.
- A two-digit number can't be 0 to 9 or z.
- Add any other logic that rules out impossible chocolates.
- "I'm not sure, hold steady" is an acceptable answer. A confident wrong answer
  is not. Tune confidence so it only answers when it is sure.

## Step 4: the no-limits list
Attempt every item. Each one ends either proven with numbers on the scoreboard
or logged in IMPOSSIBLE.md. None may be skipped silently.
1. Unlimited training photos from 3D. I have a separate 3D project (NACROL)
   with Blender models of zChocolat products. Ask me which chocolate models
   exist. If they're good enough, render each chocolate thousands of times with
   random lighting, angles, backgrounds and phone-camera effects, and test
   whether training on those images raises the real-photo score.
2. A self-improving overnight loop: train, score, study the failures, make or
   request data aimed at those failures, retrain, repeat unattended until the
   score stops improving. Leave me a morning report.
3. Under one second, fully on the phone, working with no signal after the
   first load.
4. Any phone: older and newer iPhones and Androids, plus QR codes opened inside
   other apps' browsers. Handle a refused camera permission gracefully.
5. Hard cases: a bitten chocolate, a worn or melted number, candlelight or
   restaurant lighting, steep angles.
6. "Not a zChocolat chocolate": say so politely instead of guessing.
7. A new or seasonal chocolate added in minutes from a few photos.
8. Whole-box scan (prototype on a branch only; single chocolates stay the
   priority). One look at an open box: recognise the assortment, label every
   chocolate in place over the live camera view, and cope with eaten ones and a
   box turned the wrong way round.
9. After the scan: tasting notes, the favourites/tasting list, the one-time
   welcome offer, and a one-tap way to send the same box to someone else. Show
   it in the phone's language automatically (English first, French ready).
10. Corporate engagement report: anonymous counts per corporate order (how many
    recipients scanned, which chocolates, when), on a page we could show a
    corporate client. No personal data.
11. Beyond chocolates: macarons and other zChocolat products.
12. Read-aloud mode for people who can't easily read the screen.

## Guardrails
- The live client page does not change until I say so. All work happens on
  branches and test pages. Keep the current model so we can roll back.
- Never delete test photos, test logs or old models.
- Never invent chocolate facts. Flavours, ingredients and allergens come only
  from zchocolat.com data.
- Recipients see this, so the design must follow zchocolat.com and look
  luxurious. Every customer step must be very easy and never confusing.
- Privacy: camera images stay on the phone unless I agree otherwise. No client
  or recipient names in the public repo. No passwords or keys in the repo. Tell
  me if the admin passcode can be read in the public code.
- No paid services, sign-ups or spending without asking me.
- Never edit anything in my NACROL folder. Ask me for exports.

## IMPOSSIBLE.md
Create it at the top of the repo. One entry per failed attempt:
- Title, date and the model you were running as
- What was attempted and the target
- The exact brief and context you worked from
- The check it failed, with numbers (for example: wrong-answer rate 4.2%
  against a 1% target in warm light)
- What you tried
- Best guess why: model limit / not enough data / unclear brief / missing tool
- What would unlock it
- Retest: at the next major model release, or when a named condition is met
Nothing goes in until you've tried at least two different approaches and
tightened the brief once. Many "impossible" tasks are just unclear briefs. Add
one command that reruns every entry, so retesting with a new model is easy.

## How to report to me
- I'm not a developer. Use plain English.
- Start each task with a checklist and predicted times, and tick steps off.
- Tell me how each thing was done (code, training, renders).
- End each session with: the scoreboard before and after, what was promoted,
  what was killed and why, what went into IMPOSSIBLE.md, and what you need from
  me (for example the photo shot list).
- Keep the zScanner progress document up to date.

## Done means
- The audit is delivered.
- The locked test set, the scoring command, the scoreboard and the gate all
  work.
- At least four recognisers are scored, and the winner beats the current model.
- Every no-limits item is either proven with numbers or logged in IMPOSSIBLE.md.
- The client page is untouched until I say go.

---

## Corrections from Lorcan, 9 Dec 2026 (they override the text above)
1. `claude/zscanner-face-recognition-upgrade-prompt.md` doesn't exist. Skip it. The face-recognition idea is already
   built as the chocoprint step, so count that as contender (b) and try to beat it.
2. Ignore "each on its own branch". The rule in CLAUDE.md stands: work on main only. Keep the contenders in the
   experiments folder, and nothing reaches the client page without Lorcan's go.
3. All the chocolate models exist in NACROL; Lorcan will send exports (possibly Maxime's models rather than Julien's).
4. No new phone tests for a while: improve the project with what is on disk.
5. Corporate report: Nico can host the counting (see `docs/CORPORATE-REPORT.md`).

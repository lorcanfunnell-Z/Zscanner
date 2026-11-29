# zScanner: the client-ready sheet

Agreed with Lorcan line by line on 29 Nov 2026. The scanner is **client ready when every line below passes on the same
build** (line 8). Change a line only with Lorcan's agreement, and note the date and reason at the bottom.

A "chocolate scan" is one exam scan of a real zChocolat chocolate; a "Nothing shot" is one with no zChocolat chocolate
in view. "Proven" means at 95% confidence (exact binomial, one-sided), the same standard as `training/scorecard.py`.

---

## 1. Wrong answers

**At most 1 wrong in 100 chocolate scans, proven**, on exam scans of chocolates the gallery has never seen.

Each of these counts as **wrong**:
- an answer that names the wrong chocolate (late answers included);
- a "not certain" whose three chips do not include the right chocolate.

A "not certain" with the right chocolate among the chips is a fair outcome, not a mistake (the chips are what future
right answers are built from), but it still counts against line 3.

Pass marks: 299 or more chocolate scans with 0 wrong; 473 or more with 1; 628 or more with 2.
**With the planned 336-scan exam this means zero wrong.**

## 2. No weak chocolate

- Each of the 28 chocolates is **answered right in at least 3 of its 4 scans in every exam list**.
- **No lookalike pair is confused more than once across the whole exam** (13/19, 6/9, 20/21/23/24, 12/22, 4/7, 5/6,
  16/22 and any new one), to show the pair is mostly fixed.

## 3. Answer rate

**At least 90% of chocolate scans get an answer, proven.** A "not certain" with chips counts as not answered: the chips
are a fallback, and the aim is that clients never need them. Nothing shots are not counted here.

Pass marks: 312 or more answered out of 336 (92.9%); 279 out of 300.

## 4. Speed

- **4a. Every chocolate scan ends within 5 s of the chocolate being held still in view** (the settle gate), with an
  answer or "not certain". Blurry or dark frames pause the clock; **10 s on the wall clock is the backstop** no scan
  ever goes past. (A hard 5 s was tried and gave too many "not certain" scans.)
- **4b. No slower than today:** half of right answers within 3 s. Faster is always the aim; this line stops a more
  accurate change from quietly making it slower. The median is reported in every exam.
- **4c. No waiting around on arrival:** the camera opens straight away with the progress shown (within 2 s); the
  scanner is ready within 10 s on a first visit over ordinary 4G, and within 5 s on a return visit.

## 5. Nothing in frame

**Nothing is recognised and no scan starts until a zChocolat chocolate is in view.** On every Nothing shot the clock
never starts, no chocolate is named, and the hint stays "Point at a chocolate".

- The Nothing set: the empty desk or table; the box (lid and side); the white card; the QR card; a hand; a pen;
  another brand's chocolate.
- **At least 30 Nothing shots across the exam, at least 3 of each kind. Pass mark: zero answered.**
  (Exam mode deals 8 per list today, 24 over three lists: it needs 10 per list.)
- **Broken or bitten piece:** must never be named wrongly (a wrong one counts under line 1). Answering it is welcome,
  not required.
- **Two or more chocolates in view:** the scanner answers the one nearest the centre of the ring, scored like any
  other scan.

## 6. Real-world coverage

The targets in lines 1-5 hold in the conditions clients will actually be in.

- **6a. Fresh and aged chocolates:** at least one exam list on pieces 2-4 weeks old.
- **6b. Other people (a separate test, not scored in the exam):** zChocolat colleagues who have not been shown how to
  hold the phone or place the chocolate use the scanner while Lorcan watches and notes how they use it and where they
  hit setbacks (hesitation, misread hints, placing the chocolate oddly). The findings feed the design and the hints.
- **6c. Many kinds of phone:** the exam spreads across at least 3 iPhone models (one about 5 years old) and at least 2
  Androids (one budget model). A phone too old to run the scanner gets the single-photo path or a polite message,
  never a broken page.
- **6d. Both ways in:** scanning the QR card with the phone's camera, and typing or tapping the printed link under it.
  Both open the same site in the phone's normal browser (Safari or Chrome). If the camera cannot be used, the
  single-photo path works.
- **6e. Readable in any light and on any background:** daylight, direct sun, lamp, dim evening; wood, white, dark,
  patterned cloth, a napkin, a hand. Lines 1-4 hold in full in all of these.
  **Known limits:** a steep phone angle and holding it too far away. There the scanner gives a hint ("Hold the phone
  flatter", "Move a little closer") or "not certain", never a wrong answer.

## 7. Client basics

- **7a. One permission prompt, the camera.** No tilt prompt unless a test shows it clearly helps.
- **7b. Automatic reinforcement off at launch** (it adds a confident answer's fingerprint to the gallery for the rest
  of the visit; never measured, and a wrong one could repeat the mistake). It can come back only after an exam
  measures it.
- **7c. A zChocolat address and account** before any QR card is printed.
- **7d. French and English** at launch, following the phone's language.
- **7e. A privacy line:** "Your camera images never leave your phone." (True today: everything runs on the phone.)
- **7f. The luxury look holds on a small phone**, matching zchocolat.com, nothing cut off.
- **7g. Every chocolate card is correct at launch** (name, filling, tasting note, buy link), checked against
  zchocolat.com.

## 8. Proof

- **8a. One build, all lines.** Every line passes on the same frozen build. If anything in the scanner changes, the
  exam starts again on fresh scans.
- **8b. Never-seen chocolates.** No photo of the exam pieces goes into the gallery or training, before or during the
  exam.
- **8c. Size.** At least 336 chocolate scans (3 lists of 112, every chocolate 4 times per list) plus at least 30
  Nothing shots, spread across line 6: one list on aged pieces, the different phones, sun and dim light.
- **8d. First attempts only.** Each scan counts as it first happened, no retakes; scored with
  `python3 training/exam_report.py` and the scorecard, ranges quoted.
- **8e. If it fails,** the confusion list says which chocolates or settings need more photos or work; a later exam is
  a new sitting, not a patch on this one.

---

## Where we stand (Exam sitting 1, 23 Nov 2026, scanner-v63)

| line | sitting 1 | verdict |
|---|---|---|
| 1. wrong | 5 wrong answers + 1 chip miss in 112 chocolate scans | fail (needs 0 in 336) |
| 2. weak chocolates | N°24 never answered; N°11, N°14 not certain 3 of 4; N°19 → 13 three times | fail |
| 3. answered | 84 of 112 (75%) | fail (needs 92.9%) |
| 4a/4b. speed | right answers median 2.6 s, nine in ten within 4.6 s; 10 s backstop in place | likely pass, to confirm |
| 4c. first visit | not measured | to test |
| 5. Nothing | 3 of 8 answered (the finder gate stops all of them in replay, admin page only) | fail, fix on the way |
| 6. coverage | fresh pieces, one phone, indoor light only | not tested |
| 7. basics | reinforcement on; no French; not yet on a zChocolat address | not done |

Nearly all of the gap in lines 1-3 is the lookalike pairs and the fresh-chocolate drift (the gallery, the shell
colour, which way up), so it needs better models and photos, not looser rules.

---

## Plans after the sheet

### Assortments
Scanning the box itself would show which assortment it is, in 3D, and the client taps any chocolate in it to see its
card. When this arrives, the box moves out of line 5's Nothing list.
- **Camera route:** recognise the box or tray layout. A big piece of work: new photos and probably a new model.
- **Link route (simpler, no recognition):** every card leads to the same site, but the link could still end
  differently per box type (for example `.../app/?box=heritage`) and land on the same page already knowing the
  assortment. This works only if cards are printed or packed per box type; if one identical card goes in every box,
  it is the camera route.
- Either way it needs the 3D assortment view, built from Julien's chocolate model.

### Live data from zchocolat.com
Chocolate cards (names, fillings, notes, buy links, and later prices or stock) fed live from the zchocolat.com shop,
so they never go out of date. Depends on Nico's PrestaShop module. The scanner keeps its built-in cards as a backup so
it never breaks if the website is slow or down.

---

## Changes to this sheet
- 29 Nov 2026: first version, agreed with Lorcan.

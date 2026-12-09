# zScanner scoreboard

Every recogniser scored on the locked test set (`locked/manifest.json`) with `python3 tools/score.py <name>`. Written by that command: do not edit by hand.

**Targets:** at most 1 wrong per 100 answered (stretch 1 per 1,000); answer rate as high as possible (stretch 95%); under 3 s (stretch 1 s).

**In bold: the champion** - what the client page runs. Nothing replaces it without beating it here (`python3 tools/gate.py`) and Lorcan's go.

## Whole scans, replayed from the phone's own frames

The decision replayed frame by frame from what the phone logged during each scan, so the times are the phone browser's. The models are the ones that ran on the day.

| recogniser | answered | right | wrong | wrong per 100 answered (95% range) | Nothing shots answered | right answer: median / nine in ten | last run |
|---|---|---|---|---|---|---|---|
| shell-first | 150/375 (40.0%) | 143 | 7 | 4.7 (2.3-9.3) | 3/13 | 0.5 s / 1.54 s | 2026-12-09 |
| chocoprint-alone | 204/375 (54.4%) | 190 | 14 | 6.9 (4.1-11.2) | 3/13 | 0.53 s / 5.01 s | 2026-12-09 |
| **live-rule-v68** | 303/375 (80.8%) | 278 | 25 | 8.3 (5.7-11.9) | 5/13 | 0.76 s / 2.87 s | 2026-12-09 |
| live-v68+mark-check | 303/375 (80.8%) | 278 | 25 | 8.3 (5.7-11.9) | 0/13 | 0.76 s / 2.87 s | 2026-12-09 |
| live-rule-v67 | 296/375 (78.9%) | 271 | 25 | 8.4 (5.8-12.2) | 5/13 | 0.78 s / 3.1 s | 2026-12-09 |
| live-rule-v65 | 287/375 (76.5%) | 263 | 24 | 8.4 (5.7-12.1) | 4/13 | 0.76 s / 2.58 s | 2026-12-09 |
| reader-alone | 82/375 (21.9%) | 62 | 20 | 24.4 (16.4-34.7) | 5/13 | 0.51 s / 1.4 s | 2026-12-09 |

What each one is:

- **shell-first**: c. Shell first: the shell reading decides which chocolates are possible, the chocoprint names one of those, on at least four frames in five
- **chocoprint-alone**: b. Look matching alone: the chocoprint's closest gallery match when it said the same on at least four frames in five (the shell reading only picks which Z)
- **live-rule-v68**: d. Combined, as the phone decides since scanner-v68: reader and chocoprint agree over the hold, late answer at the stop, shell checked only when the runner-up's shell differs _the champion on this track_
- **live-v68+mark-check**: d+. The live rule plus 'is there a mark at all?': no answer unless the chocoprint's best match is clear of its runner-up by 0.02 (median over the hold). A blank or unmarked thing matches every chocolate almost equally (gap 0.002-0.012 on all 13 Nothing shots; real scans answered today sit above 0.03). Threshold picked on test-14's Nothing shots, confirmed on test-15's. Only sessions from scanner-v59 on log the gap; older scans are left as they were _not in the app: needs Lorcan's go_
- **live-rule-v67**: d. Combined, as scanner-v66/67 decided: the same without the 'shell only when needed' rule
- **live-rule-v65**: d. Combined, rule E with the 5 s stop and no late answer (scanner-v60 to v65) _baseline: the rule before 24 Nov_
- **reader-alone**: a. Number reading alone: the reader's own answer when it said the same on at least four frames in five of the scan

## One picture per scan, through the models on the laptop

Each scan's saved close-up through a model folder. This is the only way to score a NEW model on old scans. One frame instead of a whole hold, so fewer answers than a real scan: compare within this table only.

| recogniser | answered | right | wrong | wrong per 100 answered (95% range) | Nothing shots answered | right answer: median / nine in ten | last run |
|---|---|---|---|---|---|---|---|
| photo-print-real+mark07 | 256/375 (68.3%) | 248 | 8 | 3.1 (1.6-6.0) | 0/13 | - | 2026-12-09 |
| photo-print-real-digits-live+digitveto | 236/375 (62.9%) | 225 | 11 | 4.7 (2.6-8.2) | 0/13 | - | 2026-12-09 |
| photo-print-real | 277/375 (73.9%) | 263 | 14 | 5.1 (3.0-8.3) | 2/13 | - | 2026-12-09 |
| photo-digits-live+digitveto | 237/375 (63.2%) | 225 | 12 | 5.1 (2.9-8.6) | 0/13 | - | 2026-12-09 |
| photo-print-real-fair | 295/375 (78.7%) | 275 | 20 | 6.8 (4.4-10.2) | 4/13 | - | 2026-12-09 |
| photo-live-v70+mark02 | 277/375 (73.9%) | 255 | 22 | 7.9 (5.3-11.7) | 0/13 | - | 2026-12-09 |
| print-base-rebuilt | 292/375 (77.9%) | 268 | 24 | 8.2 (5.6-11.9) | 2/13 | - | 2026-12-09 |
| photo-gallery-fresh | 269/375 (71.7%) | 245 | 24 | 8.9 (6.1-12.9) | 4/13 | - | 2026-12-09 |
| photo-digits-print+digits | 283/375 (75.5%) | 257 | 26 | 9.2 (6.3-13.1) | 0/13 | - | 2026-12-09 |
| **photo-live-v70** | 289/375 (77.1%) | 260 | 29 | 10.0 (7.1-14.0) | 4/13 | - | 2026-12-09 |
| photo-print-real-fair-chocoprint | 344/375 (91.7%) | 309 | 35 | 10.2 (7.4-13.8) | 2/13 | - | 2026-12-09 |
| photo-digits-digits | 222/375 (59.2%) | 199 | 23 | 10.4 (7.0-15.1) | 1/13 | - | 2026-12-09 |
| photo-v68-old-way-up | 274/375 (73.1%) | 241 | 33 | 12.0 (8.7-16.4) | 5/13 | - | 2026-12-09 |
| photo-live-v70-chocoprint | 320/375 (85.3%) | 281 | 39 | 12.2 (9.0-16.2) | 0/13 | - | 2026-12-09 |
| photo-digits-anytwo | 322/375 (85.9%) | 279 | 43 | 13.4 (10.1-17.5) | 4/13 | - | 2026-12-09 |
| print-base-rebuilt-chocoprint | 328/375 (87.5%) | 282 | 46 | 14.0 (10.7-18.2) | 1/13 | - | 2026-12-09 |
| photo-live-v70-reader | 68/375 (18.1%) | 58 | 10 | 14.7 (8.2-25.0) | 4/13 | - | 2026-12-09 |
| photo-live-v70-shellfirst | 319/375 (85.1%) | 263 | 56 | 17.6 (13.8-22.1) | 5/13 | - | 2026-12-09 |

What each one is:

- **photo-print-real+mark07**: as the phone's single-photo path decides: reader and chocoprint agree, or the two together are 99% sure (experiments/contenders/print-real/model) + 'is there a mark at all?': no answer when the chocoprint's best mark is clear of the runner-up by less than 0.07 (threshold set on test-8..12 and 144 non-locked Nothing photos, rule written beforehand) _mark check on the photo track, threshold chosen on non-locked data_
- **photo-print-real-digits-live+digitveto**: the live single-photo rule, kept only when the digit reader names the same mark (experiments/contenders/print-real/model) _retrained chocoprint (print-real) + digit-reader veto, rule written before first score; test-14/15 share pieces with the chocoprint's training photos_
- **photo-print-real**: as the phone's single-photo path decides: reader and chocoprint agree, or the two together are 99% sure (experiments/contenders/print-real/model) _gate: PASS against photo-live-v70 - real improvement (wrong answers 29 -> 14, p = 0.0026)_
- **photo-digits-live+digitveto**: the live single-photo rule, kept only when the digit reader names the same mark (app/model6) _digit reader (fair: fresh reference photos not used), rule live+digitveto written before first score_
- **photo-print-real-fair**: chocoprint fine-tuned on the reference rounds with the way up known; two-half test (each scan judged by the half that never saw that chocolate's fresh reference photos); gallery rebuilt without any fresh photo _fair two-half test of the retrained chocoprint (training/train_print_real.js); not a model folder, so not a gate run_
- **photo-live-v70+mark02**: as the phone's single-photo path decides: reader and chocoprint agree, or the two together are 99% sure (app/model6) + 'is there a mark at all?': no answer when the chocoprint's best mark is clear of the runner-up by less than 0.02 (threshold set on test-8..12 and 144 non-locked Nothing photos, rule written beforehand) _mark check on the photo track, threshold chosen on non-locked data_
- **print-base-rebuilt**: as the phone's single-photo path decides: reader and chocoprint agree, or the two together are 99% sure (app/model6) _live models with the gallery rebuilt from a fixed photo list (no fresh photos): the like-for-like baseline for the retrained chocoprint_
- **photo-gallery-fresh**: as the phone's single-photo path decides: reader and chocoprint agree, or the two together are 99% sure (experiments/contenders/gallery-fresh/model) _gate: no pass against photo-live-v70 - real regression (answered right 260 -> 245, wrong answers not significantly different, p = 0.0026)_
- **photo-digits-print+digits**: the chocoprint and the digit reader name the same mark (the reader only picks which Z) (app/model6) _digit reader (fair: fresh reference photos not used), rule print+digits written before first score_
- **photo-live-v70**: as the phone's single-photo path decides: reader and chocoprint agree, or the two together are 99% sure (app/model6) _the champion on this track: scanner-v70, models-6.2.0_
- **photo-print-real-fair-chocoprint**: chocoprint fine-tuned on the reference rounds with the way up known; two-half test (each scan judged by the half that never saw that chocolate's fresh reference photos); gallery rebuilt without any fresh photo _the retrained chocoprint alone, fair two-half test_
- **photo-digits-digits**: a. number reading, new: a digit reader (tens: none/1/2, units: 0-9 or Z) alone, 65% sure and 30 points clear (app/model6) _digit reader (fair: fresh reference photos not used), rule digits written before first score_
- **photo-v68-old-way-up**: as the phone's single-photo path decides: reader and chocoprint agree, or the two together are 99% sure (app/model6) _the which-way-up model before 30 Nov (models-6.1.4), everything else as live_
- **photo-live-v70-chocoprint**: b. look matching alone: the chocoprint's answer when it is 65% sure and 30 points clear (the reader's shell only picks which Z) (app/model6)
- **photo-digits-anytwo**: d. voting: any two of reader, chocoprint and digit reader name the same mark (app/model6) _digit reader (fair: fresh reference photos not used), rule anytwo written before first score_
- **print-base-rebuilt-chocoprint**: b. look matching alone: the chocoprint's answer when it is 65% sure and 30 points clear (the reader's shell only picks which Z) (app/model6) _live chocoprint alone on the rebuilt gallery_
- **photo-live-v70-reader**: a. number reading alone: the reader's answer when it is 65% sure and 30 points clear (app/model6)
- **photo-live-v70-shellfirst**: c. shell first: the reader's shell decides which chocolates are possible, then the chocoprint among those, 65% sure and 30 points clear (app/model6)

## Every run, oldest first

| when | recogniser | track | answered | right | wrong | wrong per 100 | commit | note |
|---|---|---|---|---|---|---|---|---|
| 2026-12-09 04:38 | live-rule-v65 | scan | 287/375 | 263 | 24 | 8.4 | 3071bab | baseline: the rule before 24 Nov |
| 2026-12-09 04:38 | live-rule-v67 | scan | 296/375 | 271 | 25 | 8.4 | 3071bab |  |
| 2026-12-09 04:38 | reader-alone | scan | 82/375 | 62 | 20 | 24.4 | 3071bab |  |
| 2026-12-09 04:38 | chocoprint-alone | scan | 204/375 | 190 | 14 | 6.9 | 3071bab |  |
| 2026-12-09 04:38 | shell-first | scan | 150/375 | 143 | 7 | 4.7 | 3071bab |  |
| 2026-12-09 04:39 | live-rule-v68 | scan | 303/375 | 278 | 25 | 8.3 | 3071bab | the champion on this track |
| 2026-12-09 04:40 | photo-live-v70 | photo | 289/375 | 260 | 29 | 10.0 | 3071bab | the champion on this track: scanner-v70, models-6.2.0 |
| 2026-12-09 04:40 | photo-live-v70-reader | photo | 68/375 | 58 | 10 | 14.7 | 3071bab |  |
| 2026-12-09 04:40 | photo-live-v70-chocoprint | photo | 320/375 | 281 | 39 | 12.2 | 3071bab |  |
| 2026-12-09 04:40 | photo-live-v70-shellfirst | photo | 319/375 | 263 | 56 | 17.6 | 3071bab |  |
| 2026-12-09 04:40 | photo-v68-old-way-up | photo | 274/375 | 241 | 33 | 12.0 | 3071bab | the which-way-up model before 30 Nov (models-6.1.4), everything else as live |
| 2026-12-09 04:45 | photo-gallery-fresh | photo | 269/375 | 245 | 24 | 8.9 | dfc261e | gate: no pass against photo-live-v70 - real regression (answered right 260 -> 245, wrong answers not significantly different, p = 0.0026) |
| 2026-12-09 04:58 | live-v68+mark-check | scan | 303/375 | 278 | 25 | 8.3 | dfc261e | not in the app: needs Lorcan's go |
| 2026-12-09 06:43 | photo-print-real-fair | photo | 295/375 | 275 | 20 | 6.8 | 6bf2a80 | fair two-half test of the retrained chocoprint (training/train_print_real.js); not a model folder, so not a gate run |
| 2026-12-09 06:43 | photo-print-real-fair-chocoprint | photo | 344/375 | 309 | 35 | 10.2 | 6bf2a80 | the retrained chocoprint alone, fair two-half test |
| 2026-12-09 06:44 | print-base-rebuilt | photo | 292/375 | 268 | 24 | 8.2 | 6bf2a80 | live models with the gallery rebuilt from a fixed photo list (no fresh photos): the like-for-like baseline for the retrained chocoprint |
| 2026-12-09 06:44 | print-base-rebuilt-chocoprint | photo | 328/375 | 282 | 46 | 14.0 | 6bf2a80 | live chocoprint alone on the rebuilt gallery |
| 2026-12-09 07:42 | photo-print-real | photo | 277/375 | 263 | 14 | 5.1 | 6bf2a80 | gate: PASS against photo-live-v70 - real improvement (wrong answers 29 -> 14, p = 0.0026) |
| 2026-12-09 08:49 | photo-digits-digits | photo | 222/375 | 199 | 23 | 10.4 | 313292d | digit reader (fair: fresh reference photos not used), rule digits written before first score |
| 2026-12-09 08:49 | photo-digits-print+digits | photo | 283/375 | 257 | 26 | 9.2 | 313292d | digit reader (fair: fresh reference photos not used), rule print+digits written before first score |
| 2026-12-09 08:49 | photo-digits-live+digitveto | photo | 237/375 | 225 | 12 | 5.1 | 313292d | digit reader (fair: fresh reference photos not used), rule live+digitveto written before first score |
| 2026-12-09 08:49 | photo-digits-anytwo | photo | 322/375 | 279 | 43 | 13.4 | 313292d | digit reader (fair: fresh reference photos not used), rule anytwo written before first score |
| 2026-12-09 08:50 | photo-print-real-digits-live+digitveto | photo | 236/375 | 225 | 11 | 4.7 | 313292d | retrained chocoprint (print-real) + digit-reader veto, rule written before first score; test-14/15 share pieces with the chocoprint's training photos |
| 2026-12-09 09:44 | photo-live-v70+mark02 | photo | 277/375 | 255 | 22 | 7.9 | 0fd0af9 | mark check on the photo track, threshold chosen on non-locked data |
| 2026-12-09 09:44 | photo-print-real+mark07 | photo | 256/375 | 248 | 8 | 3.1 | 0fd0af9 | mark check on the photo track, threshold chosen on non-locked data |

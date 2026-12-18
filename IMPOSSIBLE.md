# IMPOSSIBLE.md: what zScanner could not do yet, kept so it gets tried again

Nothing is dropped quietly. When something cannot be made to pass its check, it is written here with everything the
next attempt needs. **Rerun every entry's check in one go:** `python3 tools/impossible.py` (`--list` to see the
commands, a number to run one).

**Rules for an entry** (Lorcan's, 9 Dec 2026): nothing goes in until at least two different approaches have been
tried and the brief has been tightened once. Retest at the next major model release, or when the named condition is met.

Each entry has: title, date and the model that ran it; what was attempted and the target; the exact brief and
context; the check it failed, with numbers; what was tried; the best guess why (model limit / not enough data /
unclear brief / missing tool); what would unlock it; the retest condition and command.

---

## 1. A right answer from a steep camera angle

- **Dates and model:** 29 Oct to 4 Nov 2026, earlier Claude sessions (the model name was not recorded then; entered here 9 Dec 2026 by Claude Fable 5.2 from `docs/HISTORY.md`).
- **Attempted:** read the chocolate when the phone is held well off overhead (the test-6 session: deliberately angled shots).
- **Target:** at most 1 wrong per 100 answered, at any angle a recipient might hold the phone.
- **Brief and context:** "tilted, side-on shots should be read correctly"; the scanner's models were trained on near-overhead pictures; test-6 (28 Oct, 29 scans) is the only angled session. Tightened once on 13-16 Nov: only angles between 20° and 50° with the number face at least a third of the frame are in scope (the "corner-alignment oracle" brief, CLAUDE.md Next steps 7), which has not been shot yet.
- **The check it failed:** test-6 under the live rule: 22 answered of 29, **5 wrong: 22.7 wrong per 100 answered (10.1-43.4)** against a target of 1. Four of those are tilted, side-on or blurred frames where the chocoprint is wrong at every rotation.
- **What was tried (four approaches, all rejected by the scorecard):** (1) mild shear guesses at test time; (2) finding the four corners and un-warping the face; (3) a retrain on generated oblique views ("3f", 3 Nov: 8 scans changed one way, 6 the other, within noise); (4) a second oblique retrain ("3f-ii", 4 Nov: 7 against 8 on real sessions, and a real regression on held-out oblique renders, 126 → 83 of 320). None fixed a wrong answer; each broke right ones.
- **Best guess why:** not enough data, then a physical limit. There are 29 angled real scans and no angled reference photos; the chocolate is a pyramid with a raised number, so from the side the number is shaded and partly hidden, which a flat un-warp cannot undo.
- **What would unlock it:** real photos at measured angles (the shot list's "steep angle" row and the 60-photo oracle round); a true 3D render set from the Blender models, so the raised number is lit correctly from the side; or, cheaper, the scanner noticing the angle and asking the person to hold the phone flatter instead of answering (the gyroscope hint: needs the tilt permission on the client page, Open decisions 1).
- **3D renders, 10-11 Dec 2026 (Claude Opus 5.5):** 8,400 renders of the real 3D chocolate, tilted up to 50 deg, as a quarter of the chocoprint's training: no gain on real photos (practice 197 against 201 of 224, `docs/HISTORY.md`). The practice photos are near-overhead, so their effect on steep angles is still unmeasured: it needs real angled photos that are not in the locked set.
- **Retest:** when the angled photo round is shot (then also retrain with the renders, `training/render3d/`), or at the next major model release.
- **Retest command:** `python3 tools/score.py live-rule-v68 --only test-6`

## 2. Telling milk from dark by colour alone, in any light

- **Dates and model:** 25 and 30 Nov 2026, Claude (model name not recorded for those sessions; entered 9 Dec 2026 by Claude Fable 5.2).
- **Attempted:** a small model that looks only at colour (the picture blurred so the number cannot be read) and says dark, milk or white, to replace the reader's shell reading, which copies the reader's number guess on 90-99% of frames and called milk shells dark in the dimmer light of 30 Nov.
- **Target:** beat the reader's own shell reading on the held-back close-ups (312 of 359 right) and hold up on a session in different light.
- **Brief and context:** `training/train_shell_colour.js`: 4 folds by chocolate, N°20 left out, three classes. Tightened once: batch normalisation and 40 rounds after the first version under-trained; then light and blur settings varied.
- **The check it failed:** **234, 234, 246 and 254 right of 359** across four versions against the reader's 312; one version called 0 of 50 test-14 milk chocolates milk.
- **What was tried:** (1) 25 Nov, a number-blind colour probability used as a second shell vote in the decision; (2) 30 Nov, the stand-alone colour network in four versions (blur, size, light variation, longer training).
- **Best guess why:** not enough data of the right kind. The same chocolate's colour changes more between sessions (lamp, desk, phone exposure) than milk differs from dark inside one session; with no fixed reference in the picture the colour has no anchor.
- **What would unlock it:** a known colour in the frame to measure against (the white QR card beside the chocolate, or the box's paper cup); photos of every chocolate in many more kinds of light (shot list rows 2-4); or training the reader's shell output so it cannot see the number.
- **3D renders, 17-18 Dec 2026 (Claude Opus 5.5):** + 100 renders per chocolate in every fold. Practice (1,152 non-locked pictures) 845 -> 1015, "B PASSES" (p = 0.0000), milk pieces 328 -> 429 of 518, but test-12 (low sun) 13 -> 10 of 27. The check, once: **279 of 359** against the reader's 312 - the best so far (earlier 234-254), still short. On test-15 (dim light) colour 81 and reader 82 of 108, milk pieces 26 against 22 of 48; most misses are dark pieces read as milk on test-4 and test-6 (old, bloomed chocolates). Retest with renders: `RENDERS=experiments/render3d/train.json EPOCHS=40 node training/train_shell_colour.js`.
- **Mitigation already live:** since scanner-v68 the shell only has to fit when the runner-up has a different shell (7 more right, 0 more wrong on the locked set).
- **Retest:** when the dim, daylight and sun sittings from the shot list exist, or at the next major model release.
- **Retest command:** `EPOCHS=40 node training/train_shell_colour.js`

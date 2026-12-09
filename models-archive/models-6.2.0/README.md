# models-6.2.0 chocoprint and gallery (live 30 Nov - 9 Dec 2026)

Kept so the scanner can be rolled back. On 9 Dec 2026 the retrained chocoprint (experiments/contenders/print-real,
`training/train_print_real.js`) replaced these two parts of `app/model6`; the finder, reader, which-way-up model and
meta.json did not change.

To roll back: copy `print/` and the three `gallery.*` files from here into `app/model6`, set `MODEL_VERSION` in
`app/sw.js` back to "models-6.2.0" (and bump `VERSION`), then `python3 tools/gate.py promote --go "..."` with Lorcan's words - the gate accepts a former champion
(fingerprint ea485d3a529d75df) without a new run. Then `bash tools/check.sh --update-baseline`.

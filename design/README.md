# Design sources

The art and the raven rig are drawn in Python so one source feeds both the design board and the app.

- `art.py`: vignettes, subdeck badges, UI icons, sync seals and the logo.
- `rig.py`: the animated raven (one SVG with named parts) and its mood CSS.
- `pal.py`: the theme colours with a contrast report (the app's copy is `src/ui/theme.ts`, checked by `tests/design.test.ts`).
- `export_ts.py`: writes `src/ui/art.ts` and `src/raven.css` (run from this folder, then move the outputs as the script's paths say).

The design board: https://claude.ai/artifact/9J7nc4VJPrryaWajdrQdGU

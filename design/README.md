# Design sources

The art and the raven rig are drawn in Python so one source feeds both the design board and the app.

- `art.py`: deck vignettes, the first subdeck badges, UI icons, sync seals and the logo.
- `badges.py`: the other subdeck badges (20 × 20, one colour).
- `gen_art_ts.py`: rewrites the `VIGNETTES` and `BADGES` lines of `src/ui/art.ts` for every deck and subdeck in `src/lib/catalog.ts` (run from this folder).
- `rig.py`: the animated raven (one SVG with named parts) and its mood CSS.
- `pal.py`: the theme colours with a contrast report (the app's copy is `src/ui/theme.ts`, checked by `tests/design.test.ts`).
- `export_ts.py`: writes `src/ui/art.ts` and `src/raven.css` (run from this folder, then move the outputs as the script's paths say).

The design board: https://claude.ai/artifact/9J7nc4VJPrryaWajdrQdGU

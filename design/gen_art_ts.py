"""Regenerate the VIGNETTES and BADGES lines of src/ui/art.ts from art.py and badges.py (run from design/)."""
import json, re, art
from export_ts import styl, ink, acc, raised  # noqa: E402  (export_ts writes art.json as a side effect)
VK = ['vocabulary', 'traps', 'usage', 'collocations', 'phrasal', 'idioms', 'grammar', 'archaic', 'punctuation', 'rhetoric', 'rewrite']
cat = open('../src/lib/catalog.ts').read()
BK = [m.group(2) or m.group(1) for m in re.finditer(r"sub\('([^']+)', '[^']+'(?:, '([^']+)')?\)", cat)]
v = {k: styl(art.vignette(k, ink, acc, raised, 96).replace('width="96" height="96" ', '')) for k in VK}
b = {k: art.badge_glyph(k, 'currentColor').replace('width="20" height="20" ', '') for k in BK}
path = '../src/ui/art.ts'
lines = open(path).read().split('\n')
for i, l in enumerate(lines):
    if l.startswith('export const VIGNETTES'):
        lines[i] = f'export const VIGNETTES = {json.dumps(v)} as const;'
    if l.startswith('export const BADGES'):
        lines[i] = f'export const BADGES = {json.dumps(b)} as const;'
open(path, 'w').write('\n'.join(lines))
print(len(v), 'vignettes', len(b), 'badges', sum(map(len, v.values())) + sum(map(len, b.values())), 'bytes')

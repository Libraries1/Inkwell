"""SVG art for the Inkwell design board. Two inks per piece: ink and accent; paper fills cut-outs."""
import math

def gear_path(cx, cy, r_out, r_in, teeth, rot=0.0):
    pts = []
    n = teeth * 4
    for i in range(n):
        a = rot + 2 * math.pi * i / n
        r = r_out if (i % 4) in (1, 2) else r_in
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in pts) + "Z"

def scallop_path(cx, cy, r, bumps=14, depth=1.2):
    pts = []
    n = bumps * 8
    for i in range(n + 1):
        a = 2 * math.pi * i / n
        rr = r + depth * math.cos(bumps * a)
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return "M" + " L".join(f"{x:.2f} {y:.2f}" for x, y in pts) + "Z"

def fox_head(cx, cy, s, fill, stroke, eye, sw=2.5, flip=False):
    # face drawn around (0,0), width ~24*s
    d = "M-12 -6 L-9 -17 L-3 -9 L3 -9 L9 -17 L12 -6 Q12 6 0 12 Q-12 6 -12 -6Z"
    snout = "M-6 2 Q0 6 6 2 Q3 9 0 11 Q-3 9 -6 2Z"
    sx = -s if flip else s
    return (f'<g transform="translate({cx} {cy}) scale({sx} {s})">'
            f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{sw/s:.2f}" stroke-linejoin="round"/>'
            f'<path d="{snout}" fill="{eye}" opacity="0.9"/>'
            f'<circle cx="-4.5" cy="-2" r="1.6" fill="{stroke}"/><circle cx="4.5" cy="-2" r="1.6" fill="{stroke}"/>'
            f'<circle cx="0" cy="8" r="1.4" fill="{stroke}"/></g>')

def frame(ink, accent, tint):
    """The shared bookplate border, 96 x 96, motif circle r=32."""
    return (f'<rect x="2.5" y="2.5" width="91" height="91" rx="12" fill="none" stroke="{ink}" stroke-opacity="0.35" stroke-width="1.5"/>'
            f'<rect x="7.5" y="7.5" width="81" height="81" rx="8" fill="none" stroke="{accent}" stroke-opacity="0.55" stroke-width="1"/>'
            f'<circle cx="48" cy="48" r="32" fill="{accent}" fill-opacity="{tint}"/>'
            + "".join(f'<circle cx="{x}" cy="{y}" r="1.6" fill="{accent}"/>' for x, y in ((13, 13), (83, 13), (13, 83), (83, 83))))

def motif(kind, ink, accent, paper):
    sw = 2.5
    S = f'stroke="{ink}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round"'
    if kind == "vocabulary":  # open dictionary with a ribbon
        return (f'<path d="M51 60 L51 75 L54.5 71.5 L58 75 L58 59" fill="{accent}" {S}/>'
                f'<path d="M48 38 C40 33 30 33 22 36 L22 62 C30 59 40 59 48 64Z" fill="{paper}" {S}/>'
                f'<path d="M48 38 C56 33 66 33 74 36 L74 62 C66 59 56 59 48 64Z" fill="{paper}" {S}/>'
                f'<path d="M28 43 C33 42 38 42 43 44 M28 49 C33 48 38 48 43 50 M28 55 C32 54 36 54 40 55.5" stroke="{ink}" stroke-width="1.6" stroke-linecap="round" fill="none" opacity="0.7"/>'
                f'<path d="M53 44 C58 42 63 42 68 43 M53 50 C58 48 63 48 68 49" stroke="{accent}" stroke-width="1.8" stroke-linecap="round" fill="none"/>'
                f'<path d="M48 38 L48 64" {S}/>')
    if kind == "traps":  # a fox looking into a mirror
        return (f'<path d="M60 70 L60 76 M53 77 L67 77" {S} fill="none"/>'
                f'<ellipse cx="60" cy="46" rx="13" ry="19" fill="{paper}" {S}/>'
                f'<ellipse cx="60" cy="46" rx="8.5" ry="14" fill="{accent}" fill-opacity="0.18"/>'
                + fox_head(61, 47, 0.55, "none", accent, accent, sw=1.8, flip=True)
                + fox_head(34, 52, 0.78, accent, ink, paper))
    if kind == "usage":  # a pair of scales
        return (f'<path d="M48 27 L48 70 M38 72 L58 72 M27 36 L69 36" {S} fill="none"/>'
                f'<circle cx="48" cy="26" r="3.2" fill="{accent}" {S}/>'
                f'<path d="M30 37 L23 52 M30 37 L37 52 M66 37 L59 52 M66 37 L73 52" stroke="{ink}" stroke-width="1.6" stroke-linecap="round" fill="none"/>'
                f'<path d="M21 52 Q30 61 39 52Z" fill="{accent}" {S}/>'
                f'<path d="M57 52 Q66 61 75 52Z" fill="{accent}" {S}/>')
    if kind == "collocations":  # two birds on one branch
        bird = lambda x, y, f, flip: (
            f'<g transform="translate({x} {y}) scale({-1 if flip else 1} 1)">'
            f'<path d="M-9 2 Q-9 -9 1 -9 Q8 -9 8 -2 L13 -1 L8 2 Q6 9 -3 9 Q-10 9 -13 12 Q-11 6 -9 2Z" fill="{f}" {S}/>'
            f'<circle cx="3" cy="-4" r="1.5" fill="{paper if f != paper else ink}"/></g>')
        return (f'<path d="M20 63 Q48 55 76 60" stroke="{ink}" stroke-width="3" stroke-linecap="round" fill="none"/>'
                f'<path d="M66 59 Q71 51 77 52 Q73 59 66 59Z" fill="{accent}" {S}/>'
                + bird(36, 49, accent, False) + bird(59, 47, ink, True))
    if kind == "phrasal":  # a hot-air balloon
        return (f'<path d="M48 20 C34 20 27 31 27 40 C27 50 37 57 42.5 63 L53.5 63 C59 57 69 50 69 40 C69 31 62 20 48 20Z" fill="{accent}" {S}/>'
                f'<path d="M48 20 C41 30 41 50 45 63 M48 20 C55 30 55 50 51 63" stroke="{ink}" stroke-width="1.8" fill="none"/>'
                f'<path d="M43 63 L44 69 M53 63 L52 69" stroke="{ink}" stroke-width="1.6" stroke-linecap="round"/>'
                f'<rect x="42" y="69" width="12" height="8" rx="2" fill="{paper}" {S}/>')
    if kind == "idioms":  # a cat peeking out of a bag
        return (f'<path d="M37 47 C37 37 41 33 48 33 C55 33 59 37 59 47" fill="{ink}" {S}/>'
                f'<path d="M38.5 41 L37 29 L45 34.5Z M57.5 41 L59 29 L51 34.5Z" fill="{ink}" {S}/>'
                f'<ellipse cx="43.5" cy="42" rx="2" ry="2.6" fill="{accent}"/><ellipse cx="52.5" cy="42" rx="2" ry="2.6" fill="{accent}"/>'
                f'<path d="M27 49 Q26 75 48 75 Q70 75 69 49Z" fill="{accent}" {S}/>'
                f'<path d="M25 48 Q48 53 71 48" {S} fill="none"/>'
                f'<path d="M44 60 Q48 64 52 60" stroke="{ink}" stroke-width="1.8" fill="none" stroke-linecap="round"/>')
    if kind == "grammar":
        return (f'<path d="{gear_path(41, 53, 15, 11.5, 9)}" fill="{accent}" {S}/>'
                f'<circle cx="41" cy="53" r="4.5" fill="{paper}" {S}/>'
                f'<path d="{gear_path(61, 36, 10, 7.5, 7, 0.2)}" fill="{paper}" {S}/>'
                f'<circle cx="61" cy="36" r="2.8" fill="{accent}"/>')
    if kind == "archaic":  # a crown beside a candle
        return (f'<ellipse cx="65" cy="72" rx="9" ry="3" fill="{paper}" {S}/>'
                f'<rect x="60" y="45" width="10" height="26" rx="1.5" fill="{paper}" {S}/>'
                f'<path d="M65 45 L65 42" {S}/>'
                f'<path d="M65 28 C61 33 61 38 65 41 C69 38 69 33 65 28Z" fill="{accent}" {S}/>'
                f'<path d="M22 66 L20 44 L29 52 L36 38 L43 52 L52 44 L50 66Z" fill="{accent}" {S}/>'
                f'<path d="M21 66 H51" {S}/>'
                f'<circle cx="36" cy="59" r="2.6" fill="{paper}" {S}/>'
                f'<circle cx="20" cy="44" r="1.8" fill="{ink}"/><circle cx="36" cy="38" r="1.8" fill="{ink}"/><circle cx="52" cy="44" r="1.8" fill="{ink}"/>')
    if kind == "punctuation":  # a raven writing a comma
        return (f'<path d="M27 72 Q48 70 71 73" stroke="{ink}" stroke-width="1.6" stroke-linecap="round" fill="none" opacity="0.6"/>'
                f'<circle cx="35" cy="56" r="6.5" fill="{accent}" {S}/>'
                f'<path d="M41 57 Q42 66 32 71" fill="none" stroke="{accent}" stroke-width="5" stroke-linecap="round"/>'
                f'<path d="M50 63 Q48 46 58 37 Q63 33 68 35 Q74 37 73 44 Q72 52 66 58 Q61 63 50 63Z" fill="{ink}" {S}/>'
                f'<path d="M66 37 Q72 30 76 31 L70 39" fill="{ink}" {S}/>'
                f'<path d="M68 35 L78 33 L70 40Z" fill="{accent}" {S}/>'
                f'<circle cx="67" cy="40" r="1.6" fill="{paper}"/>'
                f'<path d="M55 48 Q60 52 64 50" stroke="{paper}" stroke-width="1.6" stroke-linecap="round" fill="none" opacity="0.7"/>'
                f'<path d="M52 63 L49 70 M57 62 L56 69" {S}/>')
    if kind == "rhetoric":  # a lyre
        return (f'<path d="M34 30 C24 34 26 50 34 56 L36 70 H60 L62 56 C70 50 72 34 62 30" fill="none" {S}/>'
                f'<path d="M34 30 C30 26 31 22 35 22 M62 30 C66 26 65 22 61 22" fill="none" {S}/>'
                f'<path d="M30 36 H66" stroke="{ink}" stroke-width="3" stroke-linecap="round"/>'
                f'<path d="M42 36 V66 M46 36 V66 M50 36 V66 M54 36 V66" stroke="{accent}" stroke-width="1.6" stroke-linecap="round"/>'
                f'<path d="M36 66 H60 V72 H36Z" fill="{accent}" {S}/>')
    if kind == "rewrite":  # an anvil with a quill on it
        return (f'<path d="M24 50 H66 C66 56 61 58 56 58 L58 66 H64 V72 H34 V66 H40 L42 58 C33 58 26 56 24 50Z" fill="{accent}" {S}/>'
                f'<path d="M66 50 L74 48 L66 54" fill="{accent}" {S}/>'
                f'<path d="M30 48 C38 34 52 26 70 22 C66 32 56 40 40 46Z" fill="{paper}" {S}/>'
                f'<path d="M31 47 L66 25" stroke="{ink}" stroke-width="1.6" stroke-linecap="round"/>'
                f'<path d="M50 36 L56 37 M58 30 L63 30.5" stroke="{ink}" stroke-width="1.4" stroke-linecap="round" opacity="0.7"/>')
    raise KeyError(kind)

def vignette(kind, ink, accent, paper, size=96, tint=0.1):
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 96 96" aria-hidden="true">'
            + frame(ink, accent, tint) + motif(kind, ink, accent, paper) + '</svg>')

# Subdeck badge glyphs, drawn on a 20 x 20 grid in one colour.
def badge_glyph(kind, c):
    S = f'stroke="{c}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"'
    g = {
        "verbs": f'<path d="M3.5 8 L4.5 2.8 L8 6.2 H12 L15.5 2.8 L16.5 8 Q16.5 13 10 17 Q3.5 13 3.5 8Z" {S}/><circle cx="7.6" cy="9.6" r="1" fill="{c}"/><circle cx="12.4" cy="9.6" r="1" fill="{c}"/><path d="M8.8 13.2 H11.2" {S}/>',
        "nouns": f'<rect x="4" y="3.5" width="12" height="13" rx="1.5" {S}/><path d="M4 8 H16 M4 12.5 H16 M9 6 H11 M9 10.3 H11 M9 14.6 H11" {S}/>',
        "adjectives": f'<path d="M10 3.5 C4.5 3.5 2.5 8 3.5 11.5 C4.5 15 8 16.5 10.5 16 C12 15.7 11 13.5 12.5 13 C15 12.5 17 11.5 16.5 8.5 C16 5 13.5 3.5 10 3.5Z" {S}/><circle cx="7" cy="8" r="1.1" fill="{c}"/><circle cx="11" cy="7" r="1.1" fill="{c}"/><circle cx="7.5" cy="12" r="1.1" fill="{c}"/>',
        "adverbs": f'<path d="M10 3 L10 17 M6 17 H14 M10 5 L16 7.5 L10 10 M10 5 L5 6.5" {S}/>',
        "linking": f'<rect x="2.5" y="7" width="9" height="6" rx="3" {S}/><rect x="8.5" y="7" width="9" height="6" rx="3" {S}/>',
        "formation": f'<rect x="2.5" y="8" width="7.5" height="8.5" rx="1.2" {S}/><rect x="10" y="3.5" width="7.5" height="8.5" rx="1.2" {S}/><path d="M4.6 14.5 L6.2 10 L7.9 14.5 M5.2 13 H7.3" {S}/><path d="M12.5 5.5 V10 M12.5 8.3 Q15.5 6.6 15.2 9.2 Q14.8 10.6 12.5 10" {S}/>',
        "period": f'<path d="M10 3 L16 5.5 V10 Q16 15 10 17.5 Q4 15 4 10 V5.5Z" {S}/><path d="M10 6 V14 M6.8 9.5 H13.2" {S}/>',
    }.get(kind)
    if g is None:
        import badges
        g = badges.glyphs(c)[kind]
    return f'<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">{g}</svg>'

# UI icons, 24 grid, 1.5 stroke, rounded ends.
def icon(name, c, size=24, sw=1.5, fill_c=None):
    S = f'stroke="{c}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round" fill="none"'
    p = {
        "back": f'<path d="M14.5 5 L7.5 12 L14.5 19" {S}/>',
        "close": f'<path d="M6 6 L18 18 M18 6 L6 18" {S}/>',
        "more": f'<circle cx="5.5" cy="12" r="1.3" fill="{c}"/><circle cx="12" cy="12" r="1.3" fill="{c}"/><circle cx="18.5" cy="12" r="1.3" fill="{c}"/>',
        "gear": f'<path d="{gear_path(12, 12, 9, 7, 8, 0.2)}" {S}/><circle cx="12" cy="12" r="3" {S}/>',
        "stats": f'<path d="M4 20 H20 M7 17 V12 M12 17 V6 M17 17 V9.5" {S}/>',
        "speaker": f'<path d="M4 9.5 H7.5 L12 5.5 V18.5 L7.5 14.5 H4Z" {S}/><path d="M15.5 9 A4 4 0 0 1 15.5 15 M18 6.5 A7.5 7.5 0 0 1 18 17.5" {S}/>',
        "search": f'<circle cx="10.5" cy="10.5" r="6" {S}/><path d="M15 15 L20 20" {S}/>',
        "book": f'<path d="M3.5 5.5 C6 4.5 9 4.5 12 6 C15 4.5 18 4.5 20.5 5.5 V19 C18 18 15 18 12 19.5 C9 18 6 18 3.5 19Z M12 6 V19.5" {S}/>',
        "quill": f'<path d="M19.5 3.5 C13 4.5 8.5 9.5 6.5 17 M19.5 3.5 C18.5 9 14.5 13 9 14.5 M19.5 3.5 L11 12 M6.5 17 L4.5 20.5" {S}/>',
        "undo": f'<path d="M9 13.5 L4.5 9 L9 4.5 M4.5 9 H14 A5.5 5.5 0 0 1 14 20 H10.5" {S}/>',
        "candle": f'<path d="M9 10.5 H15 V20 H9Z M7 20 H17" {S}/><path d="M12 3 C14 5.5 14 7.5 12 8.5 C10 7.5 10 5.5 12 3Z" fill="{fill_c or c}" stroke="{fill_c or c}" stroke-width="1" stroke-linejoin="round"/>',
        "flag": f'<path d="M5.5 21 V4 M5.5 4.5 H17 L14.5 8.5 L17 12.5 H5.5" {S}/>',
        "chev": f'<path d="M9.5 6 L15.5 12 L9.5 18" {S}/>',
    }[name]
    return f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" aria-hidden="true">{p}</svg>'

def seal(state, ink, accent, muted, paper, size=24):
    """Wax seal sync icon: synced / pending / error / offline."""
    edge = scallop_path(12, 12, 9, 12, 0.9)
    if state == "synced":
        body = f'<path d="{edge}" fill="{accent}" stroke="{accent}" stroke-width="1"/><circle cx="12" cy="12" r="5.3" fill="none" stroke="{paper}" stroke-width="1.3"/><path d="M12 9 V15 M10.6 9 H13.4 M10.6 15 H13.4" stroke="{paper}" stroke-width="1.3" stroke-linecap="round"/>'
    elif state == "pending":
        body = (f'<clipPath id="half-{accent[1:]}"><rect x="0" y="0" width="12" height="24"/></clipPath>'
                f'<path d="{edge}" fill="none" stroke="{accent}" stroke-width="1.4"/>'
                f'<path d="{edge}" fill="{accent}" clip-path="url(#half-{accent[1:]})"/>'
                f'<circle cx="12" cy="12" r="5.3" fill="none" stroke="{accent}" stroke-width="1.2" stroke-dasharray="2 2"/>')
    elif state == "error":
        body = (f'<path d="{edge}" fill="{accent}" stroke="{accent}" stroke-width="1"/>'
                f'<path d="M9 3.5 L11.5 9 L9.5 12 L13 15.5 L11.5 20.5" stroke="{paper}" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>')
    else:
        body = f'<path d="{edge}" fill="none" stroke="{muted}" stroke-width="1.4"/><circle cx="12" cy="12" r="5.3" fill="none" stroke="{muted}" stroke-width="1.2"/>'
    return f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" aria-hidden="true">{body}</svg>'

def gold_defs(gid, accent, light=False):
    if light:
        stops = f'<stop offset="0" stop-color="{accent}"/><stop offset="1" stop-color="{accent}"/>'
    else:
        stops = '<stop offset="0" stop-color="#F3DB94"/><stop offset="0.45" stop-color="#D2A552"/><stop offset="0.7" stop-color="#B98A3E"/><stop offset="1" stop-color="#E9C979"/>'
    return f'<defs><linearGradient id="{gid}" x1="0" y1="0" x2="1" y2="1">{stops}</linearGradient></defs>'

def logo_inkwell(ink, paper, gid, size=96, stroke=None, defs=""):
    """Sketch A: round-bellied inkwell with a quill."""
    g = f"url(#{gid})"
    st = stroke or paper
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 96 96" aria-hidden="true">{defs}'
            f'<path d="M50 30 C55 17 66 8 82 5 C78 15 69 25 56 31Z" fill="{g}" stroke="{st}" stroke-width="2" stroke-linejoin="round"/>'
            f'<path d="M51 30 L79 7" stroke="{st}" stroke-width="1.6" stroke-linecap="round"/>'
            f'<path d="M60 22 L66 22 M66 15 L72 15.5" stroke="{st}" stroke-width="1.4" stroke-linecap="round" opacity="0.8"/>'
            f'<rect x="36" y="27" width="24" height="5" rx="2.5" fill="{g}" stroke="{st}" stroke-width="2"/>'
            f'<path d="M40 32 L40 38 L56 38 L56 32" fill="{g}" stroke="{st}" stroke-width="2" stroke-linejoin="round"/>'
            f'<path d="M48 38 C33 38 22 47 22 61 C22 76 34 86 48 86 C62 86 74 76 74 61 C74 47 63 38 48 38Z" fill="{g}" stroke="{st}" stroke-width="2"/>'
            f'<path d="M31 56 C33 49 38 45 44 44" stroke="{st}" stroke-width="2.4" stroke-linecap="round" fill="none" opacity="0.55"/>'
            f'<path d="M30 70 C38 75 58 75 66 70" stroke="{st}" stroke-width="1.6" stroke-linecap="round" fill="none" opacity="0.5"/>'
            '</svg>')

def logo_drop(paper, gid, size=96, defs=""):
    """Sketch B: an ink drop with an italic I cut out."""
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 96 96" aria-hidden="true">{defs}'
            f'<path d="M48 8 C48 8 20 42 20 60 C20 76 33 88 48 88 C63 88 76 76 76 60 C76 42 48 8 48 8Z" fill="url(#{gid})"/>'
            f'<path d="M51 40 L45 74 M44 40 H58 M38 74 H52" stroke="{paper}" stroke-width="4.5" stroke-linecap="round"/>'
            f'<path d="M31 58 C31 52 34 47 37 44" stroke="{paper}" stroke-width="2.5" stroke-linecap="round" fill="none" opacity="0.5"/>'
            '</svg>')

def logo_seal(paper, gid, size=96, defs=""):
    """Sketch C: a wax seal stamped with an italic I and a quill."""
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 96 96" aria-hidden="true">{defs}'
            f'<path d="{scallop_path(48, 48, 40, 16, 2.6)}" fill="url(#{gid})"/>'
            f'<circle cx="48" cy="48" r="30" fill="none" stroke="{paper}" stroke-width="2"/>'
            f'<circle cx="48" cy="48" r="25.5" fill="none" stroke="{paper}" stroke-width="1" stroke-dasharray="1.5 3"/>'
            f'<path d="M52 30 L44 66 M43 30 H60 M36 66 H53" stroke="{paper}" stroke-width="4.5" stroke-linecap="round"/>'
            f'<path d="M66 28 C60 33 56 42 54 52 M66 28 C66 36 61 44 55 49" stroke="{paper}" stroke-width="2" stroke-linecap="round" fill="none" opacity="0.85"/>'
            '</svg>')

def raven(ink_line, body, accent, detail, size=160):
    """The raven asleep on the inkwell (done for today). detail draws lines inside the body."""
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 160 160" aria-hidden="true">'
            f'<rect x="58" y="96" width="44" height="7" rx="3.5" fill="{accent}" stroke="{ink_line}" stroke-width="2.5"/>'
            f'<path d="M80 103 C60 103 46 115 46 131 C46 146 61 154 80 154 C99 154 114 146 114 131 C114 115 100 103 80 103Z" fill="{accent}" stroke="{ink_line}" stroke-width="2.5"/>'
            f'<path d="M56 126 C58 118 64 113 71 112" stroke="{ink_line}" stroke-width="2.5" stroke-linecap="round" fill="none" opacity="0.45"/>'
            f'<path d="M118 80 L146 90 L140 95 L117 93Z" fill="{body}" stroke="{ink_line}" stroke-width="2.5" stroke-linejoin="round"/>'
            f'<path d="M48 90 C44 68 60 50 86 50 C106 50 121 62 123 79 C124 88 118 96 107 97.5 L60 98.5 C54 98.5 49 95 48 90Z" fill="{body}" stroke="{ink_line}" stroke-width="2.5" stroke-linejoin="round"/>'
            f'<path d="M70 66 C84 60 99 65 108 79 M78 75 C88 73 98 77 104 85 M86 84 C92 84 98 87 101 91" stroke="{detail}" stroke-width="2.2" stroke-linecap="round" fill="none"/>'
            f'<circle cx="54" cy="66" r="16" fill="{body}" stroke="{ink_line}" stroke-width="2.5"/>'
            f'<path d="M40 63 Q30 64 18 73 Q31 75 41 74Z" fill="{accent}" stroke="{ink_line}" stroke-width="2.2" stroke-linejoin="round"/>'
            f'<path d="M48 63 Q52.5 67.5 58 63" stroke="{detail}" stroke-width="2.4" stroke-linecap="round" fill="none"/>'
            f'<path d="M62 79 L66 84 L70 79" stroke="{detail}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity="0.8"/>'
            f'<path d="M66 98 L64 104 M76 98 L75 104" stroke="{ink_line}" stroke-width="2.5" stroke-linecap="round"/>'
            f'<text x="34" y="44" font-family="Cormorant Garamond, serif" font-style="italic" font-weight="600" font-size="22" fill="{accent}">z</text>'
            f'<text x="20" y="27" font-family="Cormorant Garamond, serif" font-style="italic" font-weight="600" font-size="15" fill="{accent}" opacity="0.7">z</text>'
            '</svg>')

def raven_pose(pose, line, body, accent, detail, size=120, paper=None):
    """Standing raven companion in one of several moods. 120 x 120 viewBox."""
    paper = paper or detail
    sw = 2.5
    L = f'stroke="{line}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round"'
    D = f'stroke="{detail}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"'
    hop = -10 if pose in ('nailed', 'streak') else 0
    head_rot = {'thinking': -16, 'missed': 14, 'hello': -6, 'letter': 0}.get(pose, 0)
    out = [f'<svg width="{size}" height="{size}" viewBox="0 0 120 120" aria-hidden="true">']
    # ground shadow
    out.append(f'<ellipse cx="60" cy="112" rx="{22 if hop else 28}" ry="3.5" fill="{line}" opacity="0.18"/>')
    out.append(f'<g transform="translate(0 {hop})">')
    # tail
    out.append(f'<path d="M40 86 L20 100 L26 105 L46 94Z" fill="{body}" {L}/>')
    # legs
    if hop:
        out.append(f'<path d="M54 97 L50 106 M66 97 L69 106" {L} fill="none"/>')
    else:
        out.append(f'<path d="M54 97 V110 M66 97 V110 M50 110 H58 M62 110 H70" {L} fill="none"/>')
    # raised wings behind body
    if pose in ('nailed', 'streak'):
        out.append(f'<path d="M48 70 C38 54 28 46 16 44 C22 58 32 70 46 80Z" fill="{body}" {L}/>')
        out.append(f'<path d="M74 70 C86 56 96 50 106 50 C100 62 90 72 76 80Z" fill="{body}" {L}/>')
    # body
    out.append(f'<path d="M60 52 C44 52 36 66 38 80 C40 94 50 100 60 100 C72 100 82 92 82 78 C82 62 74 52 60 52Z" fill="{body}" {L}/>')
    # folded wing / chest lines
    if pose == 'hello':
        out.append(f'<path d="M50 66 C40 56 34 46 34 36 C42 42 50 52 56 64" fill="{body}" {L}/>')
        out.append(f'<path d="M36 40 L40 44 M38 36 L42 41" {D}/>')
    elif pose not in ('nailed', 'streak'):
        out.append(f'<path d="M46 68 C54 64 64 68 70 80 C62 80 54 86 50 94" {D}/>')
    out.append(f'<path d="M64 84 L68 88 L72 84" {D} opacity="0.8"/>')
    # ruffled feathers when missed
    if pose == 'missed':
        out.append(f'<path d="M40 60 L34 56 M44 55 L40 48 M78 60 L84 56" {L}/>')
    # head
    out.append(f'<g transform="rotate({head_rot} 70 46)">')
    out.append(f'<circle cx="70" cy="44" r="17" fill="{body}" {L}/>')
    out.append(f'<path d="M64 28 L62 22 M70 27 L71 20" {L}/>')
    # beak
    if pose == 'letter':
        out.append(f'<rect x="88" y="40" width="24" height="16" rx="2" fill="{paper}" {L} transform="rotate(8 100 48)"/>')
        out.append(f'<path d="M88.5 41 L100 50 L111.5 43" {L} fill="none" transform="rotate(8 100 48)"/>')
        out.append(f'<circle cx="100" cy="51" r="3" fill="{accent}" transform="rotate(8 100 48)"/>')
    out.append(f'<path d="M85 40 Q98 42 106 48 Q96 52 85 50Z" fill="{accent}" {L}/>')
    # eyes
    if pose in ('nailed', 'streak', 'hello'):
        out.append(f'<path d="M71 43 Q75 37 79 43" stroke="{detail}" stroke-width="2.4" stroke-linecap="round" fill="none"/>')
    elif pose == 'missed':
        out.append(f'<circle cx="75" cy="42" r="3" fill="{detail}"/><path d="M71 35 L79 37" {D}/>')
    elif pose == 'waiting':
        out.append(f'<path d="M71 42 Q75 45 79 42" stroke="{detail}" stroke-width="2.4" stroke-linecap="round" fill="none"/>')
    else:
        out.append(f'<circle cx="75" cy="42" r="3.2" fill="{detail}"/><circle cx="76" cy="41" r="1" fill="{body}"/>')
    # blush
    if pose in ('nailed', 'streak', 'hello', 'missed'):
        out.append(f'<ellipse cx="78" cy="51" rx="3.2" ry="2" fill="{accent}" opacity="0.55"/>')
    out.append('</g></g>')
    # extras
    if pose == 'nailed':
        for x, y, s in ((22, 26, 1), (100, 20, 0.8), (14, 60, 0.6)):
            out.append(f'<path transform="translate({x} {y}) scale({s})" d="M0 -7 L2 -2 L7 0 L2 2 L0 7 L-2 2 L-7 0 L-2 -2Z" fill="{accent}"/>')
    if pose == 'streak':
        out.append(f'<text x="96" y="24" font-family="Inter, sans-serif" font-size="13" font-weight="700" fill="{accent}" text-anchor="middle">×5</text>')
        out.append(f'<path d="M14 30 Q20 22 26 30 M18 18 L22 14" stroke="{accent}" stroke-width="2.2" stroke-linecap="round" fill="none"/>')
        out.append(f'<path transform="translate(104 64) scale(0.7)" d="M0 -7 L2 -2 L7 0 L2 2 L0 7 L-2 2 L-7 0 L-2 -2Z" fill="{accent}"/>')
    if pose == 'thinking':
        out.append(f'<circle cx="94" cy="18" r="3" fill="{accent}"/><circle cx="103" cy="12" r="3" fill="{accent}" opacity="0.7"/><circle cx="112" cy="8" r="3" fill="{accent}" opacity="0.4"/>')
    if pose == 'waiting':
        out.append(f'<text x="92" y="22" font-family="Cormorant Garamond, serif" font-style="italic" font-weight="600" font-size="20" fill="{accent}">z</text>')
    if pose == 'missed':
        out.append(f'<path d="M96 20 C96 20 91 27 91 30 C91 33 93.5 35 96 35 C98.5 35 101 33 101 30 C101 27 96 20 96 20Z" fill="{accent}" opacity="0.85"/>')
    out.append('</svg>')
    return ''.join(out)

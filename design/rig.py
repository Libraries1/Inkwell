"""The animated raven rig: one SVG with named parts; CSS classes on a wrapper pick the mood."""

STAR = "M0 -7 C0.6 -2.2 2.2 -0.6 7 0 C2.2 0.6 0.6 2.2 0 7 C-0.6 2.2 -2.2 0.6 -7 0 C-2.2 -0.6 -0.6 -2.2 0 -7Z"

def rig(c, size=360, uid='a', crop=False):
    """c: dict with line, body, accent, detail, pupil, paper, sheen."""
    line, body, acc, det, pup, paper = c['line'], c['body'], c['accent'], c['detail'], c['pupil'], c['paper']
    L = f'stroke="{line}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"'
    T = f'stroke="{line}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"'
    D = f'stroke="{det}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"'
    vb, h = ('8 40 144 150', size * 150 // 144) if crop else ('0 0 160 190', size * 190 // 160)
    o = [f'<svg class="rv" width="{size}" height="{h}" viewBox="{vb}" aria-hidden="true">']
    # inkwell (asleep only)
    o.append(f'<g class="p-ink">'
             f'<rect x="57" y="132" width="46" height="8" rx="4" fill="{acc}" {L}/>'
             f'<path d="M80 140 C59 140 45 152 45 168 C45 182 60 188 80 188 C100 188 115 182 115 168 C115 152 101 140 80 140Z" fill="{acc}" {L}/>'
             f'<path d="M56 162 C58 154 64 149 71 148" {T} opacity="0.5"/>'
             f'<path d="M60 178 C70 182 90 182 100 178" {T} opacity="0.35"/></g>')
    o.append(f'<ellipse class="p-shadow" cx="80" cy="182" rx="30" ry="3.6" fill="{line}" opacity="0.16"/>')
    o.append('<g transform="translate(20 70)"><g class="p-pos"><g class="p-jump">')
    # legs and toes
    o.append(f'<g class="p-legs"><path d="M55 97 V109 M66 97 V109" {L} fill="none"/>'
             f'<path d="M49 111 L55 109 L60 111 M55 109 L56 112 M61 111 L66 109 L71 111 M66 109 L67 112" {T}/></g>')
    o.append('<g class="p-breathe">')
    # tail
    o.append(f'<g class="p-tail"><path d="M43 87 L22 100 L24.5 104 L29 103 L31 107 L47 95Z" fill="{body}" {L}/>'
             f'<path d="M27 101 L40 92 M31 104 L43 94" {T} opacity="0.6"/></g>')
    # wings up (behind body)
    o.append(f'<g class="w-up w-left"><path d="M50 70 C40 55 29 47 16 45 C19 50 20 53 24 56 C21 57 22 61 26 63 C25 67 33 74 46 80Z" fill="{body}" {L}/>'
             f'<path d="M24 56 C32 58 38 62 44 68 M26 63 C33 66 38 70 44 74" {T} opacity="0.6"/></g>')
    o.append(f'<g class="w-up w-right"><path d="M74 70 C85 56 95 50 107 50 C104 55 103 57 99 60 C102 61 100 65 97 66 C97 70 89 75 77 80Z" fill="{body}" {L}/>'
             f'<path d="M99 60 C92 61 85 65 80 70 M97 66 C90 68 85 72 80 76" {T} opacity="0.6"/></g>')
    # body + sheen
    o.append(f'<path d="M60 52 C45 52 37 64 38 79 C39 93 49 100 60 100 C72 100 82 93 82 79 C82 63 74 52 60 52Z" fill="{body}" {L}/>')
    o.append(f'<path d="M44 74 C44 86 51 94 60 96 C53 92 49 85 48 75Z" fill="{c["sheen"]}" opacity="0.5"/>')
    o.append(f'<path d="M63 83 L67 87 L71 83 M57 89 L61 93 L65 89" stroke="{det}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity="0.55"/>')
    # folded wing
    o.append(f'<g class="w-fold"><path d="M48 63 C60 58 75 64 80 80 C76 90 66 96 54 96 C58 86 57 73 48 63Z" fill="{body}" {L}/>'
             f'<path d="M58 72 C64 74 70 79 73 86 M55 80 C60 82 64 86 66 92" {D} opacity="0.75"/></g>')
    # waving wing (hello)
    o.append(f'<g class="w-wave"><path d="M50 72 C42 62 36 50 35 38 C38 39 40 41 41 44 C43 41 46 42 46 45 C49 44 51 47 50 50 C53 56 56 63 57 70Z" fill="{body}" {L}/>'
             f'<path d="M41 44 C44 52 48 60 52 66" {T} opacity="0.6"/></g>')
    # ruffled feathers (oops)
    o.append(f'<g class="p-ruffle"><path d="M39 63 L32 59 M42 57 L37 50 M81 63 L88 59 M78 57 L83 51" {L}/></g>')
    # head
    o.append('<g class="p-head"><g class="p-tilt">')
    o.append(f'<path d="M61 32 C60 24 64 22 66.5 27 C67 21 72 20 72.5 27.5" fill="{body}" {L}/>')
    o.append(f'<circle cx="70" cy="44" r="17" fill="{body}" {L}/>')
    o.append(f'<path d="M57 48 C59 55 64 59 70 60" stroke="{c["sheen"]}" stroke-width="3" stroke-linecap="round" fill="none" opacity="0.55"/>')
    # letter (post) behind beak
    o.append(f'<g class="p-letter"><g transform="rotate(10 101 49)"><rect x="89" y="41" width="25" height="17" rx="2" fill="{paper}" {L}/>'
             f'<path d="M89.5 42 L101.5 51 L113.5 42" {T}/><circle cx="101.5" cy="52" r="3.2" fill="{acc}" stroke="{line}" stroke-width="1"/></g></g>')
    # beak: upper and lower mandible
    o.append(f'<path d="M85 38.5 C94 38 102 41.5 107.5 47 C100 47.5 92 47.5 85 47Z" fill="{acc}" {L}/>')
    o.append(f'<path d="M85 47 C92 47.5 99 48 104 49 C98 52.5 90 52.5 85 51Z" fill="{acc}" {L}/>')
    o.append(f'<path d="M85.5 41 L90 41.5" {T} opacity="0.7"/>')
    # eyes
    o.append(f'<g class="e-open"><g class="p-blink"><circle cx="75.5" cy="42" r="4.4" fill="{det}"/><circle cx="76.5" cy="42.3" r="2.6" fill="{pup}"/><circle cx="77.5" cy="41" r="1" fill="{det}"/></g></g>')
    o.append(f'<path class="e-happy" d="M71 44 Q75.5 37.5 80 44" stroke="{det}" stroke-width="2.6" stroke-linecap="round" fill="none"/>')
    o.append(f'<path class="e-closed" d="M71 42.5 Q75.5 46.5 80 42.5" stroke="{det}" stroke-width="2.6" stroke-linecap="round" fill="none"/>')
    o.append(f'<g class="e-worry"><circle cx="75.5" cy="43" r="4" fill="{det}"/><circle cx="76" cy="43.6" r="2.4" fill="{pup}"/><path d="M70.5 35.5 L80 37.5" stroke="{det}" stroke-width="2" stroke-linecap="round"/></g>')
    o.append(f'<ellipse class="p-blush" cx="79" cy="52" rx="3.4" ry="2.1" fill="{acc}" opacity="0.5"/>')
    o.append('</g></g>')  # tilt, head
    o.append('</g></g></g></g>')  # breathe, jump, pos, translate
    # extras in outer space (160 x 190)
    o.append(f'<g class="p-spark">' + ''.join(
        f'<g transform="translate({x} {y}) scale({s})"><path class="s s{i}" d="{STAR}" fill="{acc}"/></g>'
        for i, (x, y, s) in enumerate(((36, 88, 1.9), (128, 80, 1.6), (26, 134, 1.2), (136, 126, 1.0)))) + '</g>')
    o.append(f'<g class="p-streak"><text class="badge" x="128" y="96" font-family="Inter, sans-serif" font-size="15" font-weight="700" fill="{acc}" text-anchor="middle">×5</text></g>')
    o.append(f'<g class="p-dots"><circle class="d d1" cx="112" cy="92" r="3.4" fill="{acc}"/><circle class="d d2" cx="122" cy="84" r="3.8" fill="{acc}"/><circle class="d d3" cx="133" cy="76" r="4.2" fill="{acc}"/></g>')
    o.append(f'<g class="p-drop"><path class="drop" d="M118 88 C118 88 113 95 113 98.5 C113 101.5 115.3 103.5 118 103.5 C120.7 103.5 123 101.5 123 98.5 C123 95 118 88 118 88Z" fill="{acc}"/></g>')
    o.append('<g class="p-zzz">' + ''.join(
        f'<text class="z z{i}" x="{x}" y="{y}" font-family="Cormorant Garamond, serif" font-style="italic" font-weight="600" font-size="{fs}" fill="{acc}">z</text>'
        for i, (x, y, fs) in enumerate(((104, 98, 20), (104, 98, 25), (104, 98, 30)), 1)) + '</g>')
    o.append('</svg>')
    return ''.join(o)

# CSS for the rig. Moods are classes on a wrapper: m-idle, m-hello, m-nailed, m-streak, m-oops, m-thinking, m-dozing, m-post, m-asleep.
CSS = r'''
.rv g,.rv path,.rv text,.rv circle{transform-box:fill-box}
.rv .w-up,.rv .w-wave,.rv .p-ruffle,.rv .p-letter,.rv .e-happy,.rv .e-closed,.rv .e-worry,.rv .p-blush,.rv .p-spark,.rv .p-streak,.rv .p-dots,.rv .p-drop,.rv .p-zzz,.rv .p-ink{display:none}
.rv .p-breathe{transform-origin:50% 100%;animation:rv-breathe 3.6s ease-in-out infinite}
.rv .p-blink{transform-origin:50% 50%;animation:rv-blink 4.6s infinite}
.rv .p-head{transform-origin:20% 95%;animation:rv-look 7.2s ease-in-out infinite}
.rv .p-tilt{transform-origin:20% 95%;transition:transform .55s cubic-bezier(.34,1.56,.64,1)}
.rv .p-tail{transform-origin:100% 0%;animation:rv-tail 3.6s ease-in-out infinite}
.rv .p-jump,.rv .p-shadow{transform-origin:50% 100%}
.rv .p-pos{transition:transform .6s cubic-bezier(.22,1,.36,1)}
@keyframes rv-breathe{50%{transform:scale(1.012,1.028)}}
@keyframes rv-blink{0%,93%,97.5%,100%{transform:scaleY(1)}95%{transform:scaleY(.08)}}
@keyframes rv-look{0%,100%{transform:rotate(0)}28%{transform:rotate(-4deg)}34%{transform:rotate(-4deg)}62%{transform:rotate(3deg)}70%{transform:rotate(3deg)}}
@keyframes rv-tail{50%{transform:rotate(-3deg)}}
.m-hello .w-wave,.m-hello .e-happy,.m-hello .p-blush{display:inline}.m-hello .e-open{display:none}
.m-hello .w-wave{transform-origin:85% 95%;animation:rv-wave 2.2s cubic-bezier(.45,0,.55,1) infinite}
@keyframes rv-wave{0%,62%,100%{transform:rotate(0)}12%,36%{transform:rotate(-22deg)}24%,48%{transform:rotate(6deg)}}
.m-hello .p-tilt{transform:rotate(-7deg)}
.m-nailed .w-up,.m-nailed .e-happy,.m-nailed .p-blush,.m-nailed .p-spark,.m-streak .w-up,.m-streak .e-happy,.m-streak .p-blush,.m-streak .p-spark,.m-streak .p-streak{display:inline}
.m-nailed .e-open,.m-streak .e-open,.m-nailed .w-fold,.m-streak .w-fold{display:none}
.m-nailed .p-jump{animation:rv-hop 1.9s cubic-bezier(.33,0,.2,1) infinite}
.m-nailed .p-shadow{animation:rv-shadow 1.9s cubic-bezier(.33,0,.2,1) infinite}
@keyframes rv-hop{0%{transform:none}9%{transform:scale(1.07,.9)}24%{transform:translateY(-17px) scale(.95,1.07)}33%{transform:translateY(-20px) scale(1)}45%{transform:translateY(0) scale(1.09,.89)}53%{transform:scale(.97,1.04)}61%,100%{transform:none}}
@keyframes rv-shadow{0%,9%,45%,100%{transform:scale(1);opacity:.16}33%{transform:scale(.62);opacity:.08}}
.rv .w-left{transform-origin:100% 100%}.rv .w-right{transform-origin:0% 100%}
.m-nailed .w-left{animation:rv-flapl 1.9s ease-in-out infinite}.m-nailed .w-right{animation:rv-flapr 1.9s ease-in-out infinite}
@keyframes rv-flapl{0%,9%,61%,100%{transform:rotate(0)}24%{transform:rotate(14deg)}36%{transform:rotate(-10deg)}48%{transform:rotate(6deg)}}
@keyframes rv-flapr{0%,9%,61%,100%{transform:rotate(0)}24%{transform:rotate(-14deg)}36%{transform:rotate(10deg)}48%{transform:rotate(-6deg)}}
.rv .s{transform-origin:50% 50%;opacity:0}
.m-nailed .s,.m-streak .s{animation:rv-twinkle 1.9s cubic-bezier(.2,.8,.2,1) infinite}
.m-nailed .s1,.m-streak .s1{animation-delay:.42s}.m-nailed .s2,.m-streak .s2{animation-delay:.55s}.m-nailed .s3,.m-streak .s3{animation-delay:.66s}.m-nailed .s0,.m-streak .s0{animation-delay:.3s}
@keyframes rv-twinkle{0%{opacity:0;transform:scale(0) rotate(0)}18%{opacity:1;transform:scale(1.15) rotate(40deg)}30%{transform:scale(1) rotate(60deg)}55%,100%{opacity:0;transform:scale(.3) rotate(110deg)}}
.m-streak .p-jump{animation:rv-dance 1.2s cubic-bezier(.33,0,.2,1) infinite}
.m-streak .p-shadow{animation:rv-shadow 1.2s cubic-bezier(.33,0,.2,1) infinite}
@keyframes rv-dance{0%{transform:none}12%{transform:scale(1.06,.92)}30%{transform:translateY(-14px) rotate(-6deg)}45%{transform:translateY(0) scale(1.06,.92)}62%{transform:translateY(-12px) rotate(6deg)}80%{transform:scale(1.05,.93)}92%,100%{transform:none}}
.m-streak .w-left{animation:rv-flapl 1.2s ease-in-out infinite}.m-streak .w-right{animation:rv-flapr 1.2s ease-in-out infinite}
.m-streak .badge{transform-origin:50% 50%;animation:rv-pop 1.2s cubic-bezier(.34,1.56,.64,1) infinite}
@keyframes rv-pop{0%{transform:scale(.6);opacity:0}25%{transform:scale(1.15);opacity:1}45%,85%{transform:scale(1);opacity:1}100%{opacity:0}}
.m-oops .e-worry,.m-oops .p-ruffle,.m-oops .p-drop,.m-oops .p-blush{display:inline}.m-oops .e-open{display:none}
.m-oops .p-tilt{transform:rotate(13deg)}
.m-oops .p-jump{animation:rv-ruffle 2.8s ease-in-out infinite}
@keyframes rv-ruffle{0%,30%,100%{transform:none}4%{transform:translateX(-1.6px) rotate(-1deg)}8%{transform:translateX(1.6px) rotate(1deg)}12%{transform:translateX(-1.1px)}16%{transform:translateX(1px)}20%{transform:none}}
.m-oops .p-ruffle{transform-origin:50% 50%;animation:rv-tuft 2.8s ease-out infinite}
@keyframes rv-tuft{0%{opacity:0;transform:scale(.6)}6%{opacity:1;transform:scale(1.1)}14%{transform:scale(1)}60%{opacity:1}75%,100%{opacity:0}}
.m-oops .drop{transform-origin:50% 0%;animation:rv-drop 2.8s cubic-bezier(.55,0,1,.45) infinite}
@keyframes rv-drop{0%,8%{opacity:0;transform:translateY(-4px) scale(.6)}18%{opacity:.95;transform:translateY(0) scale(1)}60%{opacity:.9;transform:translateY(10px) scale(1,1.08)}80%,100%{opacity:0;transform:translateY(18px) scale(.8)}}
.m-thinking .p-dots{display:inline}.m-thinking .p-tilt{transform:rotate(-15deg)}
.rv .d{transform-origin:50% 50%}
.m-thinking .d{animation:rv-dots 2.6s ease-in-out infinite}.m-thinking .d2{animation-delay:.32s}.m-thinking .d3{animation-delay:.64s}
@keyframes rv-dots{0%,8%{opacity:0;transform:translateY(5px) scale(.5)}22%{opacity:1;transform:translateY(0) scale(1.08)}30%,62%{opacity:1;transform:scale(1)}80%,100%{opacity:0;transform:translateY(-3px) scale(.8)}}
.m-dozing .e-closed,.m-dozing .p-zzz,.m-asleep .e-closed,.m-asleep .p-zzz,.m-asleep .p-ink{display:inline}
.m-dozing .e-open,.m-asleep .e-open,.m-asleep .p-legs{display:none}
.m-dozing .p-breathe,.m-asleep .p-breathe{animation-duration:5s}
.m-dozing .p-head,.m-asleep .p-head{animation:rv-nod 5s ease-in-out infinite}
@keyframes rv-nod{0%,100%{transform:rotate(7deg)}44%{transform:rotate(15deg)}49%{transform:rotate(3deg)}56%{transform:rotate(8deg)}}
.m-asleep .p-head{animation-name:rv-nod-soft}
@keyframes rv-nod-soft{0%,100%{transform:rotate(10deg)}50%{transform:rotate(13deg)}}
.m-asleep .p-pos{transform:translateY(-44px)}.m-asleep .p-shadow{transform:translateY(6px) scale(1.25)}
.rv .z{opacity:0;transform-origin:0% 100%}
.m-dozing .z,.m-asleep .z{animation:rv-z 4.2s cubic-bezier(.25,.6,.4,1) infinite}
.m-dozing .z2,.m-asleep .z2{animation-delay:1.4s}.m-dozing .z3,.m-asleep .z3{animation-delay:2.8s}
@keyframes rv-z{0%{opacity:0;transform:translate(0,0) scale(.5) rotate(-8deg)}12%{opacity:.95}30%{transform:translate(6px,-12px) scale(.72) rotate(6deg)}52%{transform:translate(-3px,-25px) scale(.88) rotate(-6deg)}74%{opacity:.5;transform:translate(6px,-38px) scale(1) rotate(5deg)}100%{opacity:0;transform:translate(1px,-50px) scale(1.08) rotate(-3deg)}}
.m-asleep .z{animation-name:rv-z}.m-asleep .p-zzz{transform:translate(-14px,-46px)}
.m-post .p-letter{display:inline}
.m-post .p-pos{animation:rv-fly 3.4s cubic-bezier(.22,1,.36,1) infinite}
@keyframes rv-fly{0%{opacity:0;transform:translate(-130px,-70px) rotate(-12deg)}8%{opacity:1}38%{transform:translate(0,-8px) rotate(2deg)}46%{transform:translate(0,1px) scale(1.05,.93)}54%,100%{transform:none}}
.m-post .p-shadow{animation:rv-landshadow 3.4s cubic-bezier(.22,1,.36,1) infinite}
@keyframes rv-landshadow{0%,20%{transform:scale(.3);opacity:0}46%,100%{transform:scale(1);opacity:.16}}
.m-post .w-up{display:inline;animation:rv-flight 3.4s linear infinite}
.m-post .w-fold{animation:rv-fold 3.4s linear infinite}
@keyframes rv-flight{0%,4%,12%,20%,28%{transform:rotate(-26deg);opacity:1}8%,16%,24%,32%{transform:rotate(16deg);opacity:1}38%{transform:rotate(0);opacity:1}42%,100%{opacity:0}}
@keyframes rv-fold{0%,38%{opacity:0}44%,100%{opacity:1}}
.m-post .p-letter{transform-origin:0% 50%;animation:rv-swing 3.4s ease-in-out infinite}
@keyframes rv-swing{0%,46%,100%{transform:rotate(0)}56%{transform:rotate(-5deg)}66%{transform:rotate(3deg)}76%{transform:rotate(-1deg)}}
.rm .rv *{animation:none!important;transition:opacity .1s!important}
@media (prefers-reduced-motion:reduce){.rv *{animation:none!important}}
'''

PALETTES = {
    'inkwell': dict(line='#EFE8D8', body='#1F2739', accent='#D8B266', detail='#EFE8D8', pupil='#0F1420', paper='#EFE8D8', sheen='#323C52'),
    'parchment': dict(line='#3A2A1B', body='#3A2A1B', accent='#7E2632', detail='#FAF3E3', pupil='#3A2A1B', paper='#FFFAEF', sheen='#5A4632'),
}

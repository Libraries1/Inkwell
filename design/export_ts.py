import re, json, art, rig
def styl(svg):
    def fix(m):
        tag=m.group(0)
        props=[]
        def take(mm):
            props.append(f'{mm.group(1)}:{mm.group(2)}'); return ''
        tag=re.sub(r' (fill|stroke|stop-color)="(var\([^)]*\))"', take, tag)
        if props:
            tag=tag[:-2]+f' style="{";".join(props)}"/>' if tag.endswith('/>') else tag[:-1]+f' style="{";".join(props)}">'
        return tag
    return re.sub(r'<[a-zA-Z][^<>]*>', fix, svg)
V=lambda n: f'var(--{n})'
ink,acc,raised,paper,onacc,muted=V('ink'),V('accent'),V('raised'),V('paper'),V('on-accent'),V('muted')
out={}
out['vignettes']={k: styl(art.vignette(k, ink, acc, raised, 96).replace('width="96" height="96" ','')) for k in ('vocabulary','traps','usage','collocations','phrasal','idioms','grammar')}
out['badges']={k: styl(art.badge_glyph(k, 'currentColor').replace('width="20" height="20" ','')) for k in ('verbs','nouns','adjectives','adverbs','linking','formation','period')}
out['icons']={k: art.icon(k,'currentColor',24,1.6).replace('width="24" height="24" ','') for k in ('back','close','more','gear','stats','speaker','search','book','quill','undo','flag','chev')}
out['icons']['candle']=styl(art.icon('candle','currentColor',24,1.5,V('accent')).replace('width="24" height="24" ',''))
out['seals']={s: styl(art.seal(s,ink,acc if s!='error' else V('again'),muted,paper,24).replace('width="24" height="24" ','')) for s in ('synced','pending','error','offline')}
d=art.gold_defs('inkgold','var(--deco)',False)
d=d.replace('stop-color="#F3DB94"','stop-color="var(--gold-1)"').replace('stop-color="#D2A552"','stop-color="var(--gold-2)"').replace('stop-color="#B98A3E"','stop-color="var(--gold-3)"').replace('stop-color="#E9C979"','stop-color="var(--gold-4)"')
out['logo']=styl(art.logo_inkwell(ink,paper,'inkgold',96,stroke=paper,defs=d).replace('width="96" height="96" ',''))
pal=dict(line=V('rv-line'),body=V('rv-body'),accent=V('accent'),detail=V('rv-detail'),pupil=V('rv-pupil'),paper=V('rv-paper'),sheen=V('rv-sheen'))
r=rig.rig(pal,100)
r=re.sub(r' width="\d+" height="\d+"','',r,count=1)
out['raven']=styl(r)
out['ravenCss']=rig.CSS.strip()
json.dump(out,open('art.json','w'))
print({k:(len(v) if isinstance(v,str) else sum(len(x) for x in v.values())) for k,v in out.items()})

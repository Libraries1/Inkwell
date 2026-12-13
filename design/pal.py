import json,colorsys
def lum(h):
    h=h.lstrip('#'); r,g,b=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    f=lambda c: c/12.92 if c<=0.04045 else ((c+0.055)/1.055)**2.4
    return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b)
def cr(a,b):
    la,lb=sorted([lum(a),lum(b)],reverse=True); return (la+0.05)/(lb+0.05)
T={
 'obsidian':dict(name='Obsidian',mode='dark',paper='#000000',surface='#101012',raised='#1A1A1E',line='#34343A',ink='#E4DED2',muted='#A29D94',accent='#9DBCEB',onaccent='#0A0F1A',deco='#9DBCEB',
   again='#C8656C',hard='#A8893A',good='#4E9A86',easy='#6F7FD0',glab='#0B0B0C'),
 'inkwell':dict(name='Inkwell',mode='dark',paper='#0F1420',surface='#161D2C',raised='#1F2739',line='#323C52',ink='#EFE8D8',muted='#A7A08F',accent='#D8B266',onaccent='#1A1306',deco='#D8B266',
   again='#CC676D',hard='#B39343',good='#56A08C',easy='#7B8AD6',glab='#0D111B'),
 'candlelight':dict(name='Candlelight',mode='dark',paper='#1C140E',surface='#261B13',raised='#31241A',line='#4A3826',ink='#D9C7A6',muted='#A8957A',accent='#E39456',onaccent='#1C0F05',deco='#E39456',
   again='#C2635A',hard='#B8964A',good='#7FA06A',easy='#B07AA0',glab='#170F09'),
 'parchment':dict(name='Parchment',mode='light',paper='#F2E8D3',surface='#FAF3E3',raised='#FFFAEF',line='#D9C9A8',ink='#3A2A1B',muted='#6B5843',accent='#7E2632',onaccent='#FFF6EA',deco='#A9843B',
   again='#8E2F36',hard='#7A5A14',good='#2F6656',easy='#3F4C93',glab='#FFF8EC'),
 'vellum':dict(name='Vellum',mode='light',paper='#F3F4F1',surface='#FFFFFF',raised='#FFFFFF',line='#D5D8D2',ink='#22262B',muted='#565C64',accent='#2840B0',onaccent='#FFFFFF',deco='#2840B0',
   again='#9A2F38',hard='#7C5A10',good='#2B6857',easy='#3A47A0',glab='#FFFFFF'),
}
out={}
for k,t in T.items():
    r={}
    for bg in ('paper','surface','raised'):
        r['ink/'+bg]=cr(t['ink'],t[bg]); r['muted/'+bg]=cr(t['muted'],t[bg])
    r['accent/paper']=cr(t['accent'],t['paper']); r['accent/surface']=cr(t['accent'],t['surface'])
    r['onaccent/accent']=cr(t['onaccent'],t['accent'])
    for g in ('again','hard','good','easy'):
        r[g+'/paper']=cr(t[g],t['paper']); r[g+'/surface']=cr(t[g],t['surface']); r['label/'+g]=cr(t['glab'],t[g])
    out[k]=r
    bad={a:round(b,2) for a,b in r.items() if b<(3 if a.split('/')[0] in('again','hard','good','easy','accent') else 4.5)}
    print(k,'FAIL',bad, ' min label',round(min(r['label/'+g] for g in ('again','hard','good','easy')),2))
json.dump({'themes':T,'ratios':out},open('/tmp/board/pal.json','w'),indent=1)

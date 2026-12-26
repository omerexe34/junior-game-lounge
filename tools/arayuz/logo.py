"""Stepdown'ın logosu ve uygulama simgesi. Levha bir basamak iner: STEP üstte, DOWN altta, binici aradan uçar. Harfler ve binici noktalardan çizilir,
yazı tipi kullanılmaz. Yazdıkları: src/ui/logo.js (başlık, yükleme ekranı), tools/android/icon.svg (bütün simgeler: node tools/android/icons.mjs).
python3 tools/arayuz/logo.py   (shapely ister)"""
import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
"""Stepdown Freeride badge. Every letter is drawn here from points; no font is used."""
import math
from shapely.geometry import Polygon, LineString, Point
from shapely.ops import unary_union
from shapely import affinity
INK,BLUE,YEL,WHITE,RED='#14202b','#1747a6','#ffc629','#fff','#e8452c'
SL=.2   # one angle for every cut
n=lambda v:f'{v:.1f}'.rstrip('0').rstrip('.') if abs(v)>=.05 else '0'
def P(p): return n(p[0])+' '+n(p[1])
def rnd(pts,f=lambda x,y:(x,y)):
    """closed outline with a radius per corner -> (path, sample points)"""
    pts=[(p[0],p[1],p[2] if len(p)>2 else 0) for p in pts]; d='';S=[];N=len(pts)
    for i,(x,y,r) in enumerate(pts):
        a,b=pts[i-1],pts[(i+1)%N]
        if r:
            la=math.dist(a[:2],(x,y));lb=math.dist(b[:2],(x,y));r=min(r,la,lb)
            ux,uy=(a[0]-x)/la,(a[1]-y)/la;vx,vy=(b[0]-x)/lb,(b[1]-y)/lb
            p0=f(x+ux*r,y+uy*r);p3=f(x+vx*r,y+vy*r);k=.42
            p1=f(x+ux*r*k,y+uy*r*k);p2=f(x+vx*r*k,y+vy*r*k)
            c=f(x,y)
            if r>4: d+=('L' if d else 'M')+P(p0)+'C'+P(p1)+' '+P(p2)+' '+P(p3)
            else: d+=('L' if d else 'M')+P(p0)+'Q'+P(c)+' '+P(p3); p1=p2=c
            for t in [j/10 for j in range(11)]:
                m=1-t;S.append(tuple(m**3*p0[q]+3*m*m*t*p1[q]+3*m*t*t*p2[q]+t**3*p3[q] for q in(0,1)))
        else: q=f(x,y);d+=('L' if d else 'M')+P(q);S.append(q)
    return d+'z',S
def glyph(c,h,s,b,k=1):
    """outline, holes, width. h height, s stem, b bar, k width factor"""
    R=h*.2;r=h*.055;c1=h*.02 if h>60 else 0
    if c=='S':
        w=h*.68*k;m=(h-b)/2
        return [[(0,0,R),(w-1,0,c1),(w-1,b,c1),(s,b,r),(s,m,r),(w,m,R),(w,h,R),(1,h,c1),(1,h-b,c1),(w-s,h-b,r),(w-s,m+b,r),(0,m+b,R)]],w
    if c=='T':
        w=h*.69*k;a=(w-s)/2;return [[(0,0,c1),(w,0,c1),(w,b,c1),(a+s,b),(a+s,h,c1),(a,h,c1),(a,b),(0,b,c1)]],w
    if c in'EF':
        w=h*.62*k;m=(h-b)/2;z=h*.035
        if c=='E':return [[(0,0,c1),(w-2*z,0,c1),(w-2*z,b,c1),(s,b),(s,m),(w-z*2,m,c1),(w-2*z,m+b,c1),(s,m+b),(s,h-b),(w,h-b,c1),(w,h,c1),(0,h,c1)]],w
        return [[(0,0,c1),(w,0,c1),(w,b,c1),(s,b),(s,m+z),(w-2*z,m+z,c1),(w-2*z,m+z+b,c1),(s,m+z+b),(s,h,c1),(0,h,c1)]],w
    if c=='P':
        w=h*.69*k;q=h*.69;return [[(0,0,c1),(w,0,R),(w,q,R),(s,q),(s,h,c1),(0,h,c1)],[(s,b),(s,q-b),(w-s,q-b,r),(w-s,b,r)]],w
    if c=='R':
        w=h*.7*k;q=h*.67;g=s*1.12;return [[(0,0,c1),(w,0,R),(w,q,R),(w-s*.3,q),(w+h*.02,h,c1),(w+h*.02-g,h,c1),(w-s*.3-g,q),(s,q),(s,h,c1),(0,h,c1)],[(s,b),(s,q-b),(w-s,q-b,r),(w-s,b,r)]],w+h*.02
    if c=='D':
        w=h*.7*k;return [[(0,0,c1),(w,0,R*1.25),(w,h,R*1.25),(0,h,c1)],[(s,b),(s,h-b),(w-s,h-b,r),(w-s,b,r)]],w
    if c=='O':
        w=h*.71*k;q=R*1.25;return [[(0,0,q),(w,0,q),(w,h,q),(0,h,q)],[(s,b,r),(s,h-b,r),(w-s,h-b,r),(w-s,b,r)]],w
    if c=='I':return [[(0,0,c1),(s,0,c1),(s,h,c1),(0,h,c1)]],s
    if c=='N':
        w=h*.74*k;return [[(0,0,c1),(s*1.02,0,c1),(w-s,h*.52),(w-s,0,c1),(w,0,c1),(w,h,c1),(w-s*1.02,h,c1),(s,h*.48),(s,h,c1),(0,h,c1)]],w
    if c=='W':
        w=h*1.04*k;t=s*.98;i=h*.1;m=w/2;g=s*.4
        return [[(0,0,c1),(t,0,c1),(t+h*.045,h*.56),(m-g,h*.17,c1),(m+g,h*.17,c1),(w-t-h*.045,h*.56),(w-t,0,c1),(w,0,c1),(w-i,h,c1),(w-i-t*1.05,h,c1),(m,h*.6),(i+t*1.05,h,c1),(i,h,c1)]],w
GAP={'ST':-.02,'TE':-.0,'EP':0,'DO':-.012,'OW':-.03,'WN':-.02,'FR':0,'RE':-.01,'RI':-.0,'DE':-.01}
def word(t,x,y,h,s,b,gap,k=1):
    d='';polys=[];x0=x
    for i,c in enumerate(t):
        o,w=glyph(c,h,s,b,k);f=lambda px,py,x=x:(x+px+SL*(h-py),y-h+py);sh=[]
        for ring in o:
            dd,S=rnd(ring,f);d+=dd;sh.append(S)
        g=Polygon(sh[0],sh[1:]);polys.append(g.buffer(0));x+=w+gap+GAP.get(t[i:i+2],0)*h
    return d,unary_union(polys),x-gap
"""Rider in flight. Centimetres; rear axle 0,0, front axle 124,0, y down. 29 inch wheels, head angle 63, 175 cm rider."""
def cap(a,ra,b,rb):
    """tapered limb: hull of two circles"""
    (x,y),(u,v)=a,b;L=math.dist(a,b);t=math.atan2(v-y,u-x);q=math.acos((ra-rb)/L)
    p=lambda c,r,w:(c[0]+r*math.cos(w),c[1]+r*math.sin(w))
    A,B,C,D=p(a,ra,t+q),p(b,rb,t+q),p(b,rb,t-q),p(a,ra,t-q)
    d=f'M{P(D)}L{P(C)}A{n(rb)} {n(rb)} 0 {int(q>math.pi/2)} 1 {P(B)}L{P(A)}A{n(ra)} {n(ra)} 0 {int(q<math.pi/2)} 1 {P(D)}z'
    return d,unary_union([Point(a).buffer(ra,24),Point(b).buffer(rb,24)]).convex_hull
def shape(pts):
    d,S=rnd(pts);return d,Polygon(S).buffer(0)
def tube(pts,w):
    return 'M'+'L'.join(P(p) for p in pts),LineString(pts).buffer(w/2,cap_style=1,join_style=1)
HIP=(-2,-73)
WR,TW=28.5,11
def lay():
    """back to front: (role, [(d, polygon, strokewidth or 0)])"""
    st=lambda pts,w:tube(pts,w)+(w,);fi=lambda x:x+(0,)
    wheel=lambda x:(f'M{n(x-WR)} 0a{WR} {WR} 0 1 0 {2*WR} 0a{WR} {WR} 0 1 0 {-2*WR} 0z',Point(x,0).buffer(WR+TW/2,48).difference(Point(x,0).buffer(WR-TW/2,48)),TW)
    return [
     ('wheel',[wheel(0),wheel(124)]),
     ('frame',[st([(0,0),(43,-1),(89,-53)],9),st([(0,0),(27,-31),(86,-62)],9),st([(84,-74),(124,0)],9)]),
     ('leg2',[fi(cap(HIP,12,(29,-43),9)),fi(cap((29,-43),9,(20,-9),6)),fi(shape([(13,-14,3),(26,-14,3),(39,-6,4),(39,3,2),(13,3,3)]))]),
     ('leg',[fi(cap(HIP,13.5,(44,-52),10.5)),fi(cap((44,-52),10.5,(51,-12),6.5)),fi(shape([(43,-16,3),(58,-16,3),(74,-6,4),(74,4,2),(43,4,3)]))]),
     ('arm',[fi(cap((78,-97),8,(97,-78),6.5)),fi(cap((94,-77),6.5,(102,-75),6.5))]),
     ('torso',[fi(shape([(-13,-88,9),(12,-106,22),(48,-125,17),(66,-114,14),(84,-104,5),(73,-86,5),(52,-93,12),(22,-76,8),(0,-68,9)]))]),
     ('head',[fi(shape([(53,-155,17),(84,-162,8),(121,-165,2),(121,-156,3),(94,-149,4),(87,-131,4),(105,-131,4),(113,-122,4),(106,-108,6),(82,-109,8),(57,-119,11)]))]),
     ('strap',[fi(shape([(48,-143,0),(92,-143,0),(91,-138.5,0),(48,-136,0)]))]),
     ('lens',[fi(shape([(97.5,-147,2),(109,-149,3),(106,-134.5,2),(92,-134.5,2)]))]),
    ]
COL=dict(wheel=WHITE,frame=YEL,leg2=WHITE,leg=WHITE,torso=YEL,arm=WHITE,head=WHITE,lens='#ff5a36',strap=INK)
def curve(g,tol=.35,k=3,u=0):
    """polygon -> closed path; k: digits kept"""
    d=''
    for q in (g.geoms if hasattr(g,'geoms') else [g]):
        for r in [q.exterior,*q.interiors]: d+='M'+'L'.join(P(c) for c in r.simplify(tol).coords[:-1])+'z'
    return d
def whole(w=1): return unary_union([x[1] for r,p in lay() for x in p if r!='strap' and (w or r!='wheel')])
def shell(b,w=1):
    """outer edge: the whole rider grown by b, wheels and frame closed"""
    g=unary_union([whole(w)]+[Point(0,0).buffer(WR),Point(124,0).buffer(WR)]*w+[Polygon([(0,0),(43,-1),(89,-53),(86,-62),(27,-31)])]).buffer(b,24)
    return unary_union([Polygon(q.exterior,[h for h in q.interiors if Polygon(h).area>90]) for q in (g.geoms if hasattr(g,'geoms') else [g])]).buffer(3).buffer(-3)
def svg(col=COL,ink=INK,halo=3.6,out=8,edge=1):
    o=f'<path fill="{ink}" stroke="{ink}" stroke-width="{n(out)}" stroke-linejoin="round" d="{curve(shell(out/2,0),.14)}{lay()[0][1][0][0]}{lay()[0][1][1][0]}"/><path fill="none" stroke="{ink}" stroke-width="{n(TW+2*out)}" d="{lay()[0][1][0][0]}{lay()[0][1][1][0]}"/>' if edge else ''
    for r,p in lay():
        c=col[r]
        if p[0][2]:
            d=''.join(x[0] for x in p);w=p[0][2]
            if r!='wheel': o+=f'<path fill="none" stroke="{ink}" stroke-width="{n(w+2*halo)}" stroke-linecap="round" stroke-linejoin="round" d="{d}"/>'
            o+=f'<path fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" d="{d}"/>'
        elif r in('lens','strap'): o+=f'<path fill="{c}"  d="{"".join(x[0] for x in p)}"/>'
        else: o+=f'<path fill="{c}" d="{"".join(x[0] for x in p)}"/>'
    # limbs share one ink joint
    o=o.replace('<path fill="#fff" d=','<path fill="#fff" @ d=').replace(f'<path fill="{YEL}" d=',f'<path fill="{YEL}" @ d=')
    return o.replace(' @','')if not halo else '<g>'+o.replace(' @',f' stroke="{ink}" stroke-width="{n(2*halo)}" stroke-linejoin="round" paint-order="stroke"')+'</g>'
def solid(gap=3.6):
    acc=None
    for r,p in lay():
        g=unary_union([x[1] for x in p])
        if r=='strap': acc=acc.difference(g);continue
        if r=='lens': gap=2.6
        acc=g if acc is None else acc.difference(g.buffer(gap,12)).union(g)
    return acc
H,S,B,G=130,35,29,8; DROP=72; M=16; k=1.2
def build(style=0,rk=k,rx=0,ry=0,ang=14):
    y=0
    d1,g1,e1=word('STEP',SL*DROP,y-DROP,H,S,B,G); e1-=SL*DROP
    d2,g2,e2=word('DOWN',e1+G+4,y,H,S,B,G)
    uP=e1+5.5+M/2+1;uP=e1+(G+3)/2
    f=lambda u,v:(u+SL*(y-v),v)
    u0,u2=-M-1,e2+M+1
    top1,top2=y-DROP-H-M,y-H-M; mid=y-DROP+M-2; bot=y+M
    pl,ps=rnd([(u0,top1,12),(uP+M-5,top1,12),(uP+M-5,top2,3),(u2,top2,12),(u2,bot,12),(u0,bot,12)],f)
    # small line sits centred in the tread under STEP
    hs=44; ys=(mid+bot)/2+hs/2+ (0 if style else 0)
    wd=lambda q:word('FREERIDE',0,0,hs,13.5,11,q[0],q[1])[2]
    kk=1.1
    while wd((8.5,kk))<e1-22: kk+=.005
    d3,g3,_=word('FREERIDE',SL*(y-ys)+0,ys,hs,13.5,11,8.5,kk)
    uY=uP-14
    yp,yps=rnd([(u0,mid,0),(uY,mid,0),(uY,bot,0),(u0,bot,12)],f)
    return dict(d1=d1,d2=d2,d3=d3,g1=g1,g2=g2,g3=g3,pl=pl,ps=ps,yp=yp,e1=e1,uP=uP,uY=uY,u2=u2,top1=top1,top2=top2,bot=bot,mid=mid,f=f,u0=u0,kk=kk)
from shapely import minimum_bounding_radius,minimum_bounding_circle,make_valid
import re
q=build(1);K=1.25;ANG=14
cx,cy=q['uP']+282,q['top2']-62
TR=lambda g:affinity.translate(affinity.scale(affinity.rotate(affinity.translate(g,-62,0),ANG,origin=(0,0)),K,K,origin=(0,0)),cx,cy)
OUT=9
edge=q['f'];divd=[edge(q['u0']-4,q['mid']),edge(q['uY'],q['mid']),edge(q['uY'],q['bot']+4)]
plate=Polygon(q['ps']);sh=TR(shell(OUT/K))
allp=unary_union([plate.buffer(OUT),sh]);x0,y0,x1,y1=allp.bounds
VB=f'{math.floor(x0-3)} {math.floor(y0-3)} {math.ceil(x1-x0+6)} {math.ceil(y1-y0+6)}'
body=(f'<path fill="{BLUE}" stroke="{INK}" stroke-width="{2*OUT}" stroke-linejoin="round" paint-order="stroke" d="{q["pl"]}"/>'
 f'<path fill="{YEL}" d="{q["yp"]}"/><path fill="none" stroke="{INK}" stroke-width="7" d="M{"L".join(P(p) for p in divd)}"/>'
 f'<path fill="{WHITE}" d="{q["d1"]}{q["d2"]}"/><path fill="{INK}" d="{q["d3"]}"/>'
 f'<g transform="translate({n(cx)} {n(cy)}) rotate({ANG}) scale({K}) translate(-62)">{svg(out=OUT/K,halo=3.4)}</g>')
small=lambda s:re.sub(r'(?<=[ MLCQA])-?0\.',lambda m:m[0].replace('0.','.'),s).replace(' -','-')
wrap=lambda vb,b:f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}">{b}</svg>'
def tidy(s): return re.sub(r' d="([^"]*)"',lambda m:' d="'+small(m[1])+'"',s)
logo=tidy(f'<svg viewBox="{VB}" aria-hidden="true">{body}</svg>'); assert "'" not in logo
(ROOT/'src/ui/logo.js').write_text("/** Oyunun adı (tools/arayuz/logo.py üretir): levha bir basamak iner, binici aradan uçar. Yükleme ekranına tools/build.mjs koyar. */\nexport const LOGO = '"+logo+"';\n",encoding='utf-8')
# one colour: real holes, nothing painted over
div=LineString(divd).buffer(4.2,cap_style=3,join_style=2)
rid=TR(solid(3.8));m=plate.buffer(OUT).difference(unary_union([q['g1'],q['g2'],q['g3'],div]))
m=m.difference(TR(shell(9/K))).union(rid)
m=unary_union([p for p in m.geoms if p.area>12])
MONO=tidy(wrap(VB,f'<path fill="{INK}" fill-rule="evenodd" d="{curve(m,.2)}"/>')) # tek renk: çıkartma ve baskı için
# icon
R0=affinity.rotate(affinity.translate(whole(),-62,0),ANG,origin=(0,0));c=minimum_bounding_circle(R0).centroid;rr=minimum_bounding_radius(R0)
ki=29/(rr+1);ICX,ICY=54.8,49.2
E1,E2,XS=72,83.6,44
ic=(f'<g id="zemin"><path fill="{BLUE}" d="M0 0H108V108H0z"/></g>'
 f'<path id="merdiven" fill="{YEL}" d="M-6 {E1}H{XS}L{n(XS-SL*(E2-E1))} {E2}H114V114H-6z" stroke="{INK}" stroke-width="2.6" stroke-linejoin="round"/>'
 f'<g id="surucu" transform="translate({n(ICX-c.x*ki)} {n(ICY-c.y*ki)}) rotate({ANG}) scale({ki:.3f}) translate(-62)">{svg(out=9,halo=3.8)}</g>')
(ROOT/'tools/android/icon.svg').write_text(tidy(wrap('0 0 108 108',ic))+'\n',encoding='utf-8')
print('logo',len(logo),'bayt')

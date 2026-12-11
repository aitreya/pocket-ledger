import sys, math
from PIL import Image, ImageDraw, ImageFont
FONT="C:/Users/aitre/Desktop/Personal/logger/node_modules/@expo-google-fonts/geist/600SemiBold/Geist_600SemiBold.ttf"
S=2160; K=S/1080  # 108dp canvas *10, supersampled 2x
INK=(13,13,17); IRIS=(176,166,255); IRIS_D=(95,73,209); WHITE=(237,236,244); GREY=(120,118,135)
def P(x): return int(x*K)
def bez(p0,p1,p2,p3,n=60):
    out=[]
    for i in range(n+1):
        t=i/n; a=(1-t)**3; b=3*(1-t)**2*t; c=3*(1-t)*t*t; d=t**3
        out.append((a*p0[0]+b*p1[0]+c*p2[0]+d*p3[0], a*p0[1]+b*p1[1]+c*p2[1]+d*p3[1]))
    return out
def stroke(d,pts,w,col):
    pts=[(P(x),P(y)) for x,y in pts]; d.line(pts,fill=col,width=P(w),joint="curve")
    r=P(w)/2
    for x,y in (pts[0],pts[-1]): d.ellipse((x-r,y-r,x+r,y+r),fill=col)
def dot(d,x,y,r,col): d.ellipse((P(x-r),P(y-r),P(x+r),P(y+r)),fill=col)
def bar(d,x0,y0,x1,y1,col): d.rounded_rectangle((P(x0),P(y0),P(x1),P(y1)),radius=P((y1-y0)/2) if (y1-y0)<(x1-x0) else P((x1-x0)/2),fill=col)

# glyphs drawn in safe zone (circle r=330 at 540,540); fg=main colour, ac=accent
def pace(d,fg,ac,faint):
    base=bez((350,700),(470,700),(560,600),(730,560))
    stroke(d,base,26,faint)
    line=bez((350,720),(500,700),(560,470),(730,400))
    stroke(d,line,46,ac); dot(d,742,396,34,ac)
def tally(d,fg,ac,faint):
    for i in range(4): bar(d,385+i*85,395,385+i*85+50,685,fg)
    stroke(d,[(345,640),(735,440)],52,ac)
def rows(d,fg,ac,faint):
    bar(d,360,400,720,456,fg); bar(d,360,512,640,568,fg); bar(d,360,624,520,680,ac)
def rupee(d,fg,ac,faint):
    f=ImageFont.truetype(FONT,P(470))
    d.text((P(540),P(560)),"₹",font=f,fill=ac,anchor="mm")
def bmono(d,fg,ac,faint):
    bar(d,400,330,470,750,fg)
    r=150; cx,cy=585,600; w=70
    d.ellipse((P(cx-r),P(cy-r),P(cx+r),P(cy+r)),fill=ac)
    d.ellipse((P(cx-r+w),P(cy-r+w),P(cx+r-w),P(cy+r-w)),fill=(0,0,0,0))
GLYPHS=[("Pace line",pace),("Tally",tally),("Ledger rows",rows),("Rupee",rupee),("b monogram",bmono)]
def tile(g,style):
    bgc={"ink":INK,"iris":IRIS_D,"themed":(226,222,245)}[style]
    im=Image.new("RGB",(S,S),bgc); lay=Image.new("RGBA",(S,S),(0,0,0,0)); d=ImageDraw.Draw(lay)
    if style=="ink": g(d,WHITE,IRIS,(60,58,72))
    elif style=="iris": g(d,WHITE,WHITE if g is not tally else INK,(140,125,225))
    else: g(d,(70,60,130),(70,60,130),(170,160,210))
    sc=0.8; n=int(S*sc); lay=lay.resize((n,n),Image.LANCZOS); im.paste(lay,((S-n)//2,(S-n)//2),lay)
    im=im.resize((540,540),Image.LANCZOS)
    m=Image.new("L",(540,540),0); ImageDraw.Draw(m).ellipse((45,45,495,495),fill=255)  # launcher circle = 72/108... show inner crop
    big=im.crop((90,90,450,450)).resize((450,450),Image.LANCZOS)
    out=Image.new("RGB",(470,470),(34,34,40)); mm=Image.new("L",(450,450),0); ImageDraw.Draw(mm).ellipse((0,0,449,449),fill=255)
    out.paste(big,(10,10),mm); return out
W=Image.new("RGB",(470*3+260,470*5),(34,34,40)); d=ImageDraw.Draw(W)
lf=ImageFont.truetype(FONT,34)
for r,(name,g) in enumerate(GLYPHS):
    d.text((20,r*470+220),f"{chr(65+r)}. {name}",font=lf,fill=(230,230,240))
    for c,st in enumerate(["ink","iris","themed"]): W.paste(tile(g,st),(260+c*470,r*470))
W.resize((W.width*2//3,W.height*2//3),Image.LANCZOS).save(sys.argv[1])

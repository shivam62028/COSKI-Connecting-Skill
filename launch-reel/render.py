from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parent
APP = ROOT.parent / 'app'
W, H = 720, 1280
NAVY = '#14263e'
CORAL = '#ff8058'
MINT = '#8ce8d0'
PALE = '#def3ff'
MUTED = '#a9bdd0'
FONT = 'C:/Windows/Fonts/segoeui.ttf'
BOLD = 'C:/Windows/Fonts/segoeuib.ttf'

def font(size, bold=False):
    return ImageFont.truetype(BOLD if bold else FONT, size)

def center(draw, y, value, size, color=PALE, bold=True):
    f = font(size, bold)
    width = draw.textbbox((0, 0), value, font=f)[2]
    draw.text(((W-width)//2, y), value, font=f, fill=color)

def start(number, kicker, title, subtitle):
    im = Image.new('RGB', (W, H), NAVY)
    d = ImageDraw.Draw(im)
    d.ellipse((-220, -420, 930, 730), outline='#314963', width=2)
    d.ellipse((-80, -280, 780, 580), outline='#314963', width=2)
    d.rounded_rectangle((42, 44, 678, 1238), radius=52, outline='#304861', width=2)
    d.text((78, 86), 'COSKI  /  CONNECTING SKILLS', font=font(21, True), fill=PALE)
    d.text((78, 163), kicker.upper(), font=font(25, True), fill=CORAL)
    for j, line in enumerate(title):
        center(d, 248+j*87, line, 64, CORAL if j == len(title)-1 else 'white')
    center(d, 466, subtitle, 26, MUTED, False)
    d.rounded_rectangle((78, 1185, 642, 1191), radius=3, fill='#40536a')
    d.rounded_rectangle((78, 1185, 78+(number+1)*94, 1191), radius=3, fill=CORAL)
    return im, d

def card(draw, box, title, caption, color, icon):
    draw.rounded_rectangle(box, radius=30, fill=color)
    x1,y1,x2,y2=box
    draw.ellipse((x1+26,y1+24,x1+93,y1+91), fill='white')
    draw.polygon([(x1+51,y1+41),(x1+51,y1+74),(x1+77,y1+57)], fill=CORAL)
    draw.text((x1+30,y1+121), title, font=font(39,True), fill='white')
    draw.text((x1+30,y1+175), caption, font=font(22), fill='white')

def scene_0():
    im,d=start(0,'welcome','Your next skill,starts here.'.split(','),'Short lessons. Real connections.')
    logo=Image.open(APP/'coski-logo.png').convert('RGBA')
    logo.thumbnail((560,210))
    backing=Image.new('RGBA',logo.size,'#ffffff')
    backing.alpha_composite(logo)
    d.rounded_rectangle((93,640,627,892),radius=36,fill='white')
    im.paste(backing.convert('RGB'),((W-logo.width)//2,667))
    center(d,990,'LEARN  •  TEACH  •  CONNECT',30,'white')
    return im

def scene_1():
    im,d=start(1,'discover','Watch skill,shorts'.split(','),'A useful idea can start something big.')
    card(d,(85,595,635,810),'CHESS','Learn a move in seconds','#503e8d','♞')
    card(d,(85,829,635,1044),'CODING','Explore a new skill','#315b4f','{')
    return im

def scene_2():
    im,d=start(2,'learn with people','Find tutors,& courses'.split(','),'Get guidance for the skills you choose.')
    d.rounded_rectangle((85,599,635,966),radius=36,fill='#f7fbff')
    d.ellipse((133,644,260,771),fill='#ffcfbd')
    d.ellipse((168,663,224,719),fill=NAVY)
    d.rounded_rectangle((149,721,243,764),radius=21,fill=NAVY)
    d.text((295,662),'Tutor profile',font=font(40,True),fill=NAVY)
    d.text((295,721),'Explore lessons',font=font(25),fill='#536b83')
    d.rounded_rectangle((126,814,594,900),radius=22,fill=CORAL)
    d.text((170,832),'Explore courses  →',font=font(30,True),fill=NAVY)
    return im

def scene_3():
    im,d=start(3,'share & connect','Post a short.,Find your people.'.split(','),'Everyone can share a short skill video.')
    d.rounded_rectangle((179,603,541,1062),radius=45,fill='#f7fbff')
    d.rounded_rectangle((194,619,526,1046),radius=32,fill='#503e8d')
    d.text((225,652),'SKILL SHORT',font=font(24,True),fill='white')
    d.ellipse((312,765,408,861),fill='white')
    d.polygon([(350,788),(350,838),(391,813)],fill=CORAL)
    d.text((225,949),'Share what',font=font(32,True),fill='white')
    d.text((225,985),'you know',font=font(32,True),fill='white')
    return im

def scene_4():
    im,d=start(4,'a place for you','Learn. Teach.,Do both.'.split(','),'Join in the way that fits you.')
    for y,word,color in [(616,'LEARNER',MINT),(758,'TUTOR',CORAL),(900,'BOTH',PALE)]:
        d.rounded_rectangle((90,y,630,y+116),radius=30,fill='#263f59',outline=color,width=3)
        d.ellipse((119,y+28,176,y+85),fill=color)
        d.text((215,y+30),word,font=font(43,True),fill='white')
    return im

def scene_5():
    im,d=start(5,'join coski','Now open,to new users!'.split(','),'The next skill could change everything.')
    d.rounded_rectangle((96,641,624,748),radius=25,fill=CORAL)
    center(d,662,'JOIN COSKI TODAY',40,NAVY)
    center(d,829,'LINK IN BIO',55,MINT)
    center(d,941,'What will you learn first?',29,PALE)
    return im

for index, builder in enumerate([scene_0,scene_1,scene_2,scene_3,scene_4,scene_5]):
    builder().save(ROOT/f'scene-{index}.png', optimize=True)

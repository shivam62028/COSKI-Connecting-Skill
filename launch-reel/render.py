import numpy as np,moderngl as gl,math,subprocess,sys
from PIL import Image,ImageDraw,ImageFont
from scipy.spatial.transform import Rotation
from functools import lru_cache
from math import sin,cos,pi
W,H=1080,1920
c=gl.create_standalone_context()
fb=c.simple_framebuffer((W,H),components=4,samples=4);fb.use()
dest=c.simple_framebuffer((W,H),components=4)
p=c.program(vertex_shader="""#version 330
in vec3 a,n;uniform mat4 M;out vec3 N,P;
void main(){P=(M*vec4(a,1)).xyz;N=mat3(M)*n;float z=10.-P.z;gl_Position=vec4(P.x*4.35,P.y*2.447,-P.z,z);}""",fragment_shader="""#version 330
in vec3 N,P;out vec4 f;uniform vec3 col;
void main(){vec3 n=normalize(N),v=normalize(vec3(0,0,10)-P),l=normalize(vec3(-.55,.85,.65));float d=dot(n,l);float rim=pow(1.-max(0.,dot(n,v)),3.);
vec3 r=reflect(-v,n);float spec=pow(max(0.,dot(r,l)),20.)*.42+smoothstep(.88,.99,r.y)*.28+pow(max(0.,dot(r,normalize(vec3(.85,.35,-.32)))),12.)*.44;
f=vec4(col*(.69+.34*d+.12*n.y)+spec+vec3(.26,.34,.48)*rim+vec3(.035,.04,.09)*(1.-d),1);}""")
def mesh(a,n):
 h,w=a.shape[:2];ix=np.arange(w*h).reshape(h,w)[:-1,:-1].flatten()[:,None]+np.array([0,1,w,1,w,w+1])
 return c.vertex_array(p,[(c.buffer(np.concatenate((a,n),2).astype('f').tobytes()),'3f 3f','a','n')],c.buffer(ix.astype('i').tobytes()))
def lathe(r,y,nr,ny):
 t=np.linspace(0,2*pi,96)[None,:]
 def xyz(r,y):
  x=np.array(r)[:,None];return np.stack([x*np.cos(t),np.array(y)[:,None]+t*0,x*np.sin(t)],2)
 return [mesh(xyz(r,y),xyz(nr,ny))]
t=np.linspace(-pi/2,pi/2,49)
ball=lathe(np.cos(t),np.sin(t),np.cos(t),np.sin(t))
@lru_cache(None)
def ring(R,r):
 t=np.linspace(0,2*pi,65)
 return lathe(R+r*np.cos(t),r*np.sin(t),np.cos(t),np.sin(t))
@lru_cache(None)
def box(x,y,z,b=.05):
 size=np.array([x,y,z])/2;out=[]
 def axis(s):return np.r_[np.linspace(-s,-s+b,8),np.linspace(s-b,s,8)]
 for i in range(3):
  u,v=np.meshgrid(axis(size[(i+1)%3]),axis(size[(i+2)%3]))
  for sign in (-1,1):
   a=np.roll(np.stack([u*0+size[i]*sign,u,v],2),i,2);q=np.clip(a,b-size,size-b);n=a-q;n/=np.linalg.norm(n,axis=2,keepdims=True);out.append(mesh(q+b*n,n))
 return out
def T(x=0,y=0,z=0,a=0,b=0,d=0,s=1):
 m=np.eye(4);m[:3,:3]=Rotation.from_euler('xyz',[a,b,d]).as_matrix()*s;m[:3,3]=[x,y,z];return m
def put(obj,color,m):
 p['M'].write(m.T.astype('f').tobytes());p['col'].value=tuple(int(color[i:i+2],16)/255 for i in (0,2,4))
 for va in obj:va.render()
A='ff784b';B='7cf2dc';L='c1a4ff';F='eefaff';D='263e66'
def pawn(m,col):
 put(ball,col,m@T(y=.63,s=.39))
 for y,r,w in [(.23,.36,.09),(-.63,.54,.115),(-.83,.59,.13)]:put(ring(r,w),col,m@T(y=y))
 put(lathebody,col,m)
lathebody=lathe([.62,.65,.46,.34,.27,.26,.33,.32,0],[-.91,-.67,-.52,-.34,-.1,.1,.21,.29,.3],[1]*9,[0,.45,.7,.43,.2,0,-.25,.8,3])
def tri():
 pts=[];ns=[]
 for z,r,zz in [(-.16,0,-1),(-.16,.07,-1),(-.13,.12,-.5),(-.09,.135,0),(.09,.135,0),(.13,.12,.5),(.16,.07,1),(.16,0,1)]:
  row=[];nr=[]
  for j in range(3):
   a=j*2*pi/3
   for b in np.linspace(a-pi/3,a+pi/3,16):
    row.append([(.5*cos(a)+r*cos(b)) if r else 0,(.5*sin(a)+r*sin(b)) if r else 0,z]);nr.append([cos(b)*(1-abs(zz)),sin(b)*(1-abs(zz)),zz])
  pts.append(row+[row[0]]);ns.append(nr+[nr[0]])
 return [mesh(np.array(pts),np.array(ns))]
triangle=tri()
def play(m):
 put(ring(1.12,.28),F,m@T(a=pi/2))
 put(triangle,A,m@T(x=-.055,s=1.08))
def person(m,col):
 put(ball,col,m@T(y=.43,s=.34));put(box(1.07,.76,.67,.32),col,m@T(y=-.4))
def board(m):
 put(box(2.75,.22,2.75,.1),D,m@T(y=-.13))
 for j in range(8):
  for k in range(8):put(box(.33,.07,.33,.025),F if (j+k)%2 else L,m@T((j-3.5)*.33,0,(k-3.5)*.33))
def art(i,m,t,u):
 if i in (0,7):play(m@T(a=.16,b=.54*sin(t*2),d=.08*sin(t),s=.97))
 if i==1:
  for j,col in enumerate([L,A,B]):
   q=m@T(0,(j-1)*.56+.09*sin(4*t+j),0,.28,.6*sin(t*1.7+j),-.09)
   put(box(2.44,.43,1.7,.11),col,q);put(box(2.34,.24,1.65,.05),F,q@T(.08,0,.055));put(box(.27,.07,.68,.03),A,q@T(.53,0,.99))
 if i in (2,4):
  q=m@T(0,-.55,0,.41,0,0,.86)@T(b=t*.45);board(q);pawn(q@T(.165,1.02+.32*abs(sin(t*3)),.165,s=.95),A);pawn(q@T(-.825,.66,-.825,s=.65),B)
 if i==3:
  q=m@T(a=.12,b=.52*sin(t*2),d=-.19,s=1.02)
  put(box(1.66,3.02,.22,.107),D,q);put(box(1.52,2.88,.11,.054),L,q@T(z=.097))
  put(box(.46,.09,.04,.019),D,q@T(0,1.28,.17))
  pawn(q@T(0,.23,.24,s=.64),F)
  put(box(1.24,.06,.04,.018),F,q@T(0,-1.15,.18));put(ball,A,q@T((u-.5)*1.18,-1.15,.21,s=.08))
  play(q@T(.54,-.57,.56,.12,-.2,0,.34))
 if i==5:
  put(ring(1,.19),L,m@T(y=-.95,a=.28))
  q=m@T(0,.16+.16*sin(t*4),0,0,.46*sin(t*3));put(box(.42,1.8,.44,.18),A,q)
  for j in (-1,1):put(box(.39,1.49,.45,.18),A,q@T(j*.4,.53,0,d=j*.79))
 if i==6:
  for j,col in [(-1,B),(1,L),(0,A)]:person(m@T(j*1.09,.2+.19*sin(t*3+j*2),-.65*abs(j),0,-j*.49,0,1.15-.21*abs(j)),col)

times=[0,2.45,5.53,7.03,10.81,12.43,15.23,19.57,22.2]
titles=[('We built a startup','called COSKI.'),('Learn a skill.','Teach one, too.'),('Better at chess?','Start here.'),('Watch a short.','Find a tutor.'),('Got a move','worth sharing?'),('Post your own','skill short.'),('Sign-ups','are open!'),('Join COSKI.','Link in bio.')]
notes=['CONNECTING SKILLS','Learn from each other','CHESS  /  SKILL SHORTS','Explore courses at your pace','YOUR TURN','Share it with other learners','Learner, tutor, or both','What will you learn first?']
@lru_cache(None)
def font(s):return ImageFont.truetype('C:/Windows/Fonts/seguisb.ttf',s)
y,x=np.mgrid[0:H,0:W];glow=np.exp(-((x-500)**2+(y-980)**2)/450000)
bg=Image.fromarray((np.array([10,21,40])+glow[:,:,None]*[32,48,73]).astype('uint8'))
del x,y,glow
@lru_cache(None)
def base(i):
 im=bg.copy();d=ImageDraw.Draw(im)
 for radius in [383,460,587]:d.ellipse((540-radius,998-radius,540+radius,998+radius),outline='#314c68',width=2)
 d.text((540,215),'C O S K I',font=font(39),fill='#eaf7ff',anchor='mm')
 d.text((540,1480),notes[i],font=font(43),fill='#c1d9eb',anchor='mm')
 return im
def frame(t):
 i=np.searchsorted(times,t,side='right')-1
 dt=t-times[i];left=times[i+1]-t;u=dt/(dt+left)
 im=base(i).copy();d=ImageDraw.Draw(im)
 for j,line in enumerate(titles[i]):
  size=105
  while font(size).getlength(line)>890:size-=2
  d.text((535,368+j*122+int(55*max(0,1-dt*5+j*.3)**3)),line,font=font(size),fill=['white','#ff865b'][j],anchor='mm')
 d.rounded_rectangle((202,1555,878,1562),4,fill='#334b66')
 d.rounded_rectangle((202,1555,210+668*t/22.2,1562),4,fill='#ff8058')
 fb.clear(0,0,0,0);c.enable(gl.DEPTH_TEST)
 ease=max(0,1-dt*3)**3;out=max(0,1-left*5)**3 if i<7 else 0
 m=T(1.6*(ease-out),-.17+.055*sin(t*3),0,0,-1.6*ease+out,-.14*ease,1-.47*ease-.36*out)
 art(i,m,t,u)
 for k in range(7):
  ang=t*.54+2*pi*k/7
  put(ball,[B,L,A,F][k%4],T(1.82*cos(ang),-.15+1.62*sin(ang),-.85+.28*sin(ang),s=.045+.03*(k%3)))
 c.copy_framebuffer(dest,fb)
 layer=Image.frombytes('RGBA',(W,H),dest.read(components=4),'raw','RGBA',0,-1)
 im.paste(layer,mask=layer.getchannel('A'))
 return im
if 'test' in sys.argv:
 proof=Image.new('RGB',(1080,960))
 for i,t in enumerate([1,3,6,8.5,11.6,13,17,21]):proof.paste(frame(t).resize((270,480)),(270*(i%4),480*(i//4)))
 proof.save('review.jpg',quality=95)
else:
 proc=subprocess.Popen('ffmpeg -loglevel error -y -f rawvideo -pix_fmt rgb24 -s 1080x1920 -r 30 -i pipe:0 -c:v libx264 -threads 5 -preset veryfast -crf 16 -pix_fmt yuv420p motion.mp4'.split(),stdin=subprocess.PIPE)
 for k in range(666):proc.stdin.write(frame(k/30).tobytes())
 proc.stdin.close();sys.exit(proc.wait())

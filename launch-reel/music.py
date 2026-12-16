import numpy as np
from scipy.io.wavfile import write
R=48000
mix=np.zeros(int(22.2*R))
rng=np.random.default_rng(8)
def hit(start,length,fn):
 i=int(start*R);a=mix[i:i+int(length*R)];t=np.arange(len(a))/R
 a+=fn(t)*np.minimum(1,t*240)*np.minimum(1,(length-t)*30)
def note(t,n,l,v):
 f=440*2**((n-69)/12)*6.283
 hit(t,l,lambda x:v*np.exp(-4*x/l)*(np.sin(f*x)+.25*np.sin(2.002*f*x)+.09*np.sin(3*f*x)))
for k in range(11):
 chord=[[50,57,61,66,69],[45,52,59,61,64],[47,54,57,62,66],[43,50,57,59,62]][k%4]
 if k==10:chord=[50,57,61,66,69]
 for j,n in enumerate(chord):note(k*2+.12+j*.025,n,2.1,.036)
 for j in range(4 if k<10 else 1):
  a=k*2+j*.5+.12
  if j%2==0:hit(a,.33,lambda t:.145*np.sin(325*t-5*np.exp(-45*t))*np.exp(-14*t))
  else:hit(a,.15,lambda t:.046*rng.normal(size=len(t))*np.exp(-35*t))
  hit(a+.25,.08,lambda t:.014*np.diff(rng.normal(size=len(t)+1))*np.exp(-51*t))
  if j!=1:note(a+.25,chord[[2,3,4,3][j]]+12,.55,.031)
for a in [2.45,5.53,7.03,10.81,12.43,15.23,19.57]:
 hit(a-.16,.38,lambda t:.011*rng.normal(size=len(t))*np.exp(-130*(t-.16)**2))
 note(a,83,.32,.028)
mix[-48000:]*=np.linspace(1,0,48000)
write('bed.wav',R,mix.astype('f'))

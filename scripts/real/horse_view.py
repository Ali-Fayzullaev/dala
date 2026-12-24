import sys; sys.path.insert(0,'scripts/real'); from exr import load; from PIL import Image; import numpy as np
T=[]
for n in ['w0_00','w0_08','w0_16','w0_24','w1_00','w1_08','g0','g1']:
    a,s=[load(f'assets-src/out/horse/{n}_{t}.exr') for t in 'as']; c=a[...,:3]*np.array([.42,.47,.58])*.9+s[...,:3]*np.array([3.4,2.1,1.05])+np.array([.62,.5,.36])*(1-a[...,3:]); T.append(np.uint8(np.clip(c,0,1)**(1/2.2)*255))
Image.fromarray(np.vstack([np.hstack(T[:4]),np.hstack(T[4:])])).save('assets-src/out/horses.jpg',quality=92)

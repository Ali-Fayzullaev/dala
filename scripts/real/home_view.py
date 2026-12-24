"""Просмотр юрты: python scripts/real/home_view.py <in|out> <куда.jpg>"""
import sys; sys.path.insert(0,'scripts/real'); from exr import load; import numpy as np; from PIL import Image
m=sys.argv[1]; a,f=load(f'assets-src/out/home_{m}_a.exr'),load(f'assets-src/out/home_{m}_f.exr'); print(a.mean((0,1)),f.mean((0,1)))
c=a[...,:3]*np.array([.25,.35,.6])*(4. if m=="in" else .10)+f[...,:3]*np.array([1.,.46,.15])*1.2+(1-a[...,3:])*np.array([.02,.03,.06]); c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14); Image.fromarray(np.uint8(np.clip(c,0,1)**(1/2.2)*255)).save(sys.argv[2],quality=92)

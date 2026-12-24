import OpenEXR, numpy as np
def load(f):
    """EXR в массив (h, w, 4), строки сверху вниз."""
    with OpenEXR.File(f) as e:
        c = e.channels(); k = 'RGBA' if 'RGBA' in c else 'RGB' if 'RGB' in c else None
        if k: return np.asarray(c[k].pixels, np.float32)
        return np.stack([np.asarray(c[n].pixels, np.float32) for n in 'RGBA' if n in c], -1)

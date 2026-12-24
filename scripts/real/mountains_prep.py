"""Рельеф и цвет гор вокруг точки съёмки: высоты Copernicus GLO-30, снимок Sentinel-2.
Веер из точки зрения: по горизонтали градусы, вглубь расстояние растёт в геометрической прогрессии.
python scripts/real/mountains_prep.py <имя> <широта> <долгота> <курс> [шаг, градусы]"""
import sys, os, json, numpy as np, rasterio
from rasterio.warp import transform
from rasterio.windows import from_bounds
from concurrent.futures import ThreadPoolExecutor
name, lat, lon, head = sys.argv[1], *map(float, sys.argv[2:5])
step = float(sys.argv[5]) if len(sys.argv) > 5 else 0.05
SRC = 'assets-src'
near, far, half = 350., 60000., 64.
az = np.arange(-half, half + step / 2, step)
ds = near * np.exp(np.arange(0, np.log(far / near), step * 0.095))
A, D = np.meshgrid(np.radians(az + head), ds)
mlat, mlon = 111320., 111320. * np.cos(np.radians(lat))
LA, LO = lat + np.cos(A) * D / mlat, lon + np.sin(A) * D / mlon
print(A.shape, 'широта %.2f..%.2f долгота %.2f..%.2f' % (LA.min(), LA.max(), LO.min(), LO.max()))

def bil(img, fy, fx):
    y = np.clip(np.floor(fy).astype(int), 0, img.shape[0] - 2); x = np.clip(np.floor(fx).astype(int), 0, img.shape[1] - 2)
    v, u = np.clip(fy - y, 0, 1), np.clip(fx - x, 0, 1)
    if img.ndim == 3: u, v = u[..., None], v[..., None]
    u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
    return (img[y, x] * (1 - u) + img[y, x + 1] * u) * (1 - v) + (img[y + 1, x] * (1 - u) + img[y + 1, x + 1] * u) * v

# высоты
H = np.zeros(A.shape, np.float32); known = np.zeros(A.shape, bool)
os.environ.update(AWS_NO_SIGN_REQUEST='YES', GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_MULTIRANGE='YES')
for la in range(int(LA.min()), int(LA.max()) + 1):
    for lo in range(int(LO.min()), int(LO.max()) + 1):
        f = f'{SRC}/dem/N{la}E{lo:03d}.tif'
        if not os.path.exists(f):
            n = f'Copernicus_DSM_COG_10_N{la}_00_E{lo:03d}_00_DEM'
            import urllib.request; print('скачиваю', n); urllib.request.urlretrieve(f'https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif', f)
        with rasterio.open(f) as r: t = r.read(1)
        m = (np.floor(LA) == la) & (np.floor(LO) == lo)
        H[m] = bil(t, (la + 1 - LA[m]) * t.shape[0] - .5, (LO[m] - lo) * t.shape[1] - .5); known |= m
h0 = float(np.median(H[:40]))

# цвет: один безоблачный день, 16 мая 2026
C = np.zeros(A.shape + (3,), np.float32)
def tile(a):
    t, dec, sat, day = a
    u = f'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/44/T/{t}/2026/5/{sat}_44T{t}_202605{day}_0_L2A/TCI.tif'
    f = f'{SRC}/dem/s2_{t}{day}.npy'
    with rasterio.open(u) as r:
        xs, ys = transform('EPSG:4326', r.crs, LO.ravel(), LA.ravel())
        xs, ys = np.reshape(xs, A.shape), np.reshape(ys, A.shape); b = r.bounds
        m = (xs > b.left + 30) & (xs < b.right - 30) & (ys > b.bottom + 30) & (ys < b.top - 30)
        if not m.any(): return t, None, None
        if os.path.exists(f): im = np.load(f)
        else: im = np.moveaxis(r.read(out_shape=(3, r.height // dec, r.width // dec)), 0, 2); np.save(f, im)
        g = (b.right - b.left) / im.shape[1]
        return t, m, bil(im.astype(np.float32), (b.top - ys[m]) / g - .5, (xs[m] - b.left) / g - .5)
# дальние снимки берём вдвое грубее: там пиксель всё равно мельче экранного
with ThreadPoolExecutor(3) as p:
    for t, m, c in p.map(tile, [('NM', 2, 'S2B', '08'), ('NN', 2, 'S2B', '08'), ('MM', 2, 'S2B', '08'), ('MN', 1, 'S2B', '08'), ('MM', 2, 'S2C', '16'), ('MN', 1, 'S2C', '16')]):
        if m is None: continue
        ok = c.sum(-1) > 8; w = np.where(m)
        C[w[0][ok], w[1][ok]] = c[ok]; print(t, m.mean())
# где снимка нет, цвет берём у точек той же высоты
no = C.sum(-1) == 0; print('без цвета %.3f' % no.mean())
hb = np.round(H / 60).astype(int)
for b in np.unique(hb[no]):
    src = C[(hb == b) & ~no]
    if len(src): k = (hb == b) & no; C[k] = src[np.random.default_rng(1).integers(len(src), size=k.sum())]
np.savez(f'{SRC}/dem/{name}.npz', H=H, C=np.uint8(C), az=az, ds=ds, h0=h0, head=head)
print('h0', h0, 'макс', H.max(), 'без цвета', (C.sum(-1) == 0).mean())

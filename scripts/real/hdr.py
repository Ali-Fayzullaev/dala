"""Чтение Radiance .hdr без сторонних библиотек."""
import numpy as np
def read(path):
    b = open(path, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); d = b[i:j].split(); H, W = int(d[1]), int(d[3]); p = j + 1; out = np.empty((H, W, 4), np.uint8); mv = memoryview(b)
    for y in range(H):
        p += 4; row = bytearray()
        while len(row) < W * 4:
            n = b[p]
            if n > 128: row += bytes([b[p + 1]]) * (n - 128); p += 2
            else: row += mv[p + 1:p + 1 + n]; p += 1 + n
        out[y] = np.frombuffer(row, np.uint8).reshape(4, W).T
    return out[..., :3].astype(np.float32) * np.exp2(out[..., 3:].astype(np.float32) - 136)

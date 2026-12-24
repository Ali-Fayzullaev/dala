// Склейка превью: node scripts/montage.mjs <файл.jpg> <колонок> картинки...
import sharp from 'sharp'
const [out, c, ...n] = process.argv.slice(2)
const cols = Number(c)
const parts = await Promise.all(n.map(async (f, i) => ({ input: await sharp(f).resize(520, 400, { fit: 'contain', background: '#222' }).toBuffer(), left: (i % cols) * 520, top: Math.floor(i / cols) * 400 })))
await sharp({ create: { width: cols * 520, height: Math.ceil(n.length / cols) * 400, channels: 3, background: '#222' } }).composite(parts).jpeg({ quality: 85 }).toFile(out)

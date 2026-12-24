// Лист кадров одной картинкой: node scripts/sheet.mjs <папка> <стиль> <проценты> [ширина кадра]
import sharp from 'sharp'
const [dir, v, list, w = '900'] = process.argv.slice(2)
const names = list.split(',').map((s) => `${dir}/v${v}-${s.padStart(2, '0')}.jpg`)
const W = Number(w)
const meta = await sharp(names[0]).metadata()
const H = Math.round((W * meta.height) / meta.width)
const cols = names.length > 1 ? 2 : 1
const rows = Math.ceil(names.length / cols)
const composite = await Promise.all(names.map(async (n, i) => ({ input: await sharp(n).resize(W, H).toBuffer(), left: (i % cols) * (W + 6), top: Math.floor(i / cols) * (H + 6) })))
await sharp({ create: { width: cols * W + (cols - 1) * 6, height: rows * H + (rows - 1) * 6, channels: 3, background: '#111' } }).composite(composite).jpeg({ quality: 90 }).toFile(`${dir}/sheet-v${v}.jpg`)

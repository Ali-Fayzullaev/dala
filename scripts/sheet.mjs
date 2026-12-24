// Лист кадров одной картинкой: node scripts/sheet.mjs <папка> <0-28:2 или 0,6,12> <файл.jpg> [ширина кадра] [колонки]
import sharp from 'sharp'
const [dir, list, out, w = '680', c = '3'] = process.argv.slice(2)
const names = list.split(',').flatMap((s) => {
  const m = s.match(/^([\d.]+)-([\d.]+)(?::([\d.]+))?$/)
  if (!m) return [s]
  const [a, b, d] = [+m[1], +m[2], +(m[3] ?? 2)]
  return Array.from({ length: Math.floor((b - a) / d + 1e-6) + 1 }, (_, i) => String(+(a + i * d).toFixed(2)))
}).map((s) => ({ s, file: `${dir}/${s.replace(/^\d(?!\d)/, (d) => '0' + d)}.jpg` }))
const W = Number(w)
const meta = await sharp(names[0].file).metadata()
const H = Math.round((W * meta.height) / meta.width)
const cols = Math.min(names.length, Number(c))
const rows = Math.ceil(names.length / cols)
const tag = (s) => Buffer.from(`<svg width="70" height="26"><rect width="70" height="26" fill="#0009"/><text x="8" y="19" font-size="17" font-family="Arial" fill="#fff">${s}%</text></svg>`)
const composite = await Promise.all(names.map(async ({ s, file }, i) => ({ input: await sharp(file).resize(W, H).composite([{ input: tag(s), left: 0, top: 0 }]).toBuffer(), left: (i % cols) * (W + 4), top: Math.floor(i / cols) * (H + 4) })))
await sharp({ create: { width: cols * W + (cols - 1) * 4, height: rows * H + (rows - 1) * 4, channels: 3, background: '#111' } }).composite(composite).jpeg({ quality: 88 }).toFile(out)

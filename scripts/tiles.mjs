// Контактный лист: node scripts/tiles.mjs <куда.jpg> <колонок> <ширина> <файлы...>
import sharp from 'sharp'

const [out, cols, width, ...files] = process.argv.slice(2)
const tiles = await Promise.all(files.map((f) => sharp(f).resize(Number(width)).toBuffer({ resolveWithObject: true })))
const h = Math.max(...tiles.map((t) => t.info.height))
await sharp({ create: { width: cols * width, height: h * Math.ceil(tiles.length / cols), channels: 3, background: '#222' } })
  .composite(tiles.map((t, i) => ({ input: t.data, left: (i % cols) * width, top: Math.floor(i / cols) * h })))
  .jpeg({ quality: 88 })
  .toFile(out)

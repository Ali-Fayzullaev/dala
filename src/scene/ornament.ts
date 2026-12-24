import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'

/** Қошқар мүйіз: пара бараньих рогов над ромбом. Рисуем сами, повторяется по горизонтали. */
export function createOrnament() {
  const S = 256
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, S, S)
  g.strokeStyle = g.fillStyle = '#fff'
  g.lineCap = g.lineJoin = 'round'
  const horn = (dir: number, x: number, y: number, r: number, w: number, flip: number) => {
    // стебель поднимается и закручивается наружу, к концу линия тоньше
    let px = x
    let py = y
    for (let i = 1; i <= 46; i++) {
      const t = i / 46
      const a = -Math.PI / 2 + t * Math.PI * 1.95
      const k = r * (1 - t * 0.72)
      const nx = x + dir * (r * 0.95 + k * Math.sin(a + Math.PI) * -1 - r * 0.0) - dir * r * 0.95 * Math.max(0, 0.18 - t) * 5.5
      const ny = y - flip * (r * 0.9 - k * Math.cos(a - Math.PI / 2) * 0.95)
      g.lineWidth = w * (1 - t * 0.45)
      if (i > 1) {
        g.beginPath()
        g.moveTo(px, py)
        g.lineTo(nx, ny)
        g.stroke()
      }
      px = nx
      py = ny
    }
  }
  horn(1, 130, 150, 50, 21, 1)
  horn(-1, 126, 150, 50, 21, 1)
  horn(1, 130, 150, 34, 15, -1)
  horn(-1, 126, 150, 34, 15, -1)
  g.beginPath()
  g.moveTo(128, 104)
  g.lineTo(150, 150)
  g.lineTo(128, 196)
  g.lineTo(106, 150)
  g.fill()
  // полуромбы на стыках держат ритм
  for (const x of [0, S]) {
    g.beginPath()
    g.moveTo(x, 196)
    g.lineTo(x + 20, 228)
    g.lineTo(x, 260)
    g.lineTo(x - 20, 228)
    g.fill()
  }
  const t = new CanvasTexture(c)
  t.wrapS = RepeatWrapping
  t.wrapT = RepeatWrapping
  t.generateMipmaps = true
  t.minFilter = LinearMipmapLinearFilter
  t.magFilter = LinearFilter
  t.anisotropy = 8
  return t
}

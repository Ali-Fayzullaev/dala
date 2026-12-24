// Что внутри GLB: node scripts/glb-info.mjs файл...
import { readFileSync } from 'node:fs'
for (const f of process.argv.slice(2)) {
  const b = readFileSync(f)
  const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString())
  let tri = 0
  let vert = 0
  const lo = [1e9, 1e9, 1e9]
  const hi = [-1e9, -1e9, -1e9]
  for (const m of j.meshes ?? [])
    for (const p of m.primitives) {
      const a = j.accessors[p.attributes.POSITION]
      vert += a.count
      tri += (p.indices === undefined ? a.count : j.accessors[p.indices].count) / 3
      a.min?.forEach((v, i) => (lo[i] = Math.min(lo[i], v)))
      a.max?.forEach((v, i) => (hi[i] = Math.max(hi[i], v)))
    }
  console.log(`\n${f} ${(b.length / 1024).toFixed(0)} КБ, треугольников ${tri}, вершин ${vert}, картинок ${j.images?.length ?? 0}`)
  console.log('  размер', hi.map((v, i) => (v - lo[i]).toFixed(2)).join(' x '), '| материалы', (j.materials ?? []).map((m) => m.name).join(', '))
  console.log('  костей', (j.skins ?? []).map((s) => s.joints.length).join(','), '|', (j.skins?.[0]?.joints ?? []).map((n) => j.nodes[n].name).join(' ').slice(0, 900))
  console.log('  анимации', (j.animations ?? []).map((a) => `${a.name} ${Math.max(...a.samplers.map((s) => j.accessors[s.input].max[0])).toFixed(2)}с`).join(', '))
}

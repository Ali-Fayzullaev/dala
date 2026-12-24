import { readFileSync } from 'node:fs'
import type { Metadata } from 'next'
import Link from 'next/link'
import { copy } from '@/content'

export const metadata: Metadata = { title: `${copy.credits} · ${copy.name}` }

/** Страница читает CREDITS.md при сборке: источник один. */
const lines = readFileSync('CREDITS.md', 'utf8').split('\n')
const cells = (l: string) => l.split('|').slice(1, -1).map((c) => c.trim())
const table = lines.filter((l) => l.startsWith('|'))
const notes = lines.slice(lines.lastIndexOf(table.at(-1)!) + 1).filter(Boolean)

/** Ссылки, жирный текст и код из markdown. */
const rich = (s: string) =>
  s.split(/(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|`[^`]+`)/).map((t, i) => {
    const a = t.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
    if (a) return <a key={i} href={a[2]} target="_blank" rel="noreferrer">{a[1]}</a>
    return t.replace(/\*\*|`/g, '')
  })

export default function Credits() {
  const [head, , ...rows] = table.map(cells)
  return (
    <main className="credits">
      <Link href="/">{copy.name}</Link>
      <h1>{copy.credits}</h1>
      <table>
        <thead>
          <tr>
            {head!.map((c) => (
              <th key={c} scope="col">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]}>
              {r.map((c, i) => (
                <td key={i} data-label={head![i]}>{rich(c)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {notes.map((n) => (
        <p key={n}>{rich(n)}</p>
      ))}
      <p>
        {copy.concept} {copy.by}
      </p>
    </main>
  )
}

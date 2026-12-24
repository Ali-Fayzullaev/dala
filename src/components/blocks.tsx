import type { AnchorHTMLAttributes } from 'react'
import Link from 'next/link'
import { copy } from '@/content'

type Go = (id: 'top' | 'stay' | 'book') => AnchorHTMLAttributes<HTMLAnchorElement>
/** Обычная ссылка на якорь: её хватает странице из готовых кадров. */
export const anchor: Go = (id) => ({ href: `#${id}` })

const Lines = ({ of }: { of: readonly string[] }) => of.map((l) => <span key={l}>{l} </span>)

export const Menu = ({ go = anchor }: { go?: Go }) => (
  <nav>
    <a className="brand" {...go('top')}>
      {copy.name}
    </a>
    <a {...go('stay')}>{copy.stay.title}</a>
    <a {...go('book')}>{copy.book}</a>
  </nav>
)

export const Dawn = () => (
  <section className="dawn" data-line="dawn">
    <h1 className="sr-only">{copy.name}</h1>
    <p>
      <Lines of={copy.tagline} />
    </p>
  </section>
)

export const Hint = () => (
  <p className="hint" data-line="hint">
    {copy.hint}
  </p>
)

export const Morning = () => (
  <p className="morning" data-line="morning">
    {copy.morning}
  </p>
)

export const Noon = () => (
  <p className="noon" data-line="day">
    <Lines of={copy.day} />
  </p>
)

export const Night = () => (
  <p className="night" data-line="night">
    <Lines of={copy.night} />
  </p>
)

export const Stay = ({ go = anchor, onPick }: { go?: Go; onPick?: (i: number) => void }) => (
  <section className="stay" id="stay" data-line="stay">
    <h2>{copy.stay.title}</h2>
    <ul>
      {copy.stay.yurts.map((y, i) => (
        <li key={y.name}>
          <a {...go('book')} onPointerEnter={() => onPick?.(i)} onPointerLeave={() => onPick?.(-1)} onFocus={() => onPick?.(i)} onBlur={() => onPick?.(-1)}>
            <strong>{y.name}</strong>
            <span>{y.about}</span>
            <em>{y.price}</em>
          </a>
        </li>
      ))}
    </ul>
  </section>
)

export const Foot = ({ children }: { children?: React.ReactNode }) => (
  <footer>
    <p>
      {copy.concept} <span className="by">{copy.by} </span>
      <Link href="/credits">{copy.credits}</Link>
    </p>
    {children}
  </footer>
)

import type { Metadata, Viewport } from 'next'
import { Forum } from 'next/font/google'
import type { ReactNode } from 'react'
import { copy } from '@/content'
import './globals.css'

const forum = Forum({ subsets: ['cyrillic', 'latin'], weight: '400', variable: '--font', display: 'swap' })

const host = process.env.NEXT_PUBLIC_SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000')
const title = `${copy.name}. ${copy.tagline[0]}`
const description = `${copy.tagline.join(' ')} ${copy.concept}`

export const metadata: Metadata = {
  metadataBase: new URL(host),
  title,
  description,
  openGraph: { title, description, type: 'website', locale: 'ru_RU', siteName: copy.name },
  twitter: { card: 'summary_large_image' },
}
export const viewport: Viewport = { themeColor: '#06070a', colorScheme: 'dark' }

/**
 * До первой отрисовки: если живая сцена возможна, показываем экран загрузки, а не запасную страницу.
 * Через 20 секунд сдаёмся, даже если не пришёл сам код сайта.
 */
const LIVE = `(function(){var h=document.documentElement;try{if(matchMedia('(prefers-reduced-motion: reduce)').matches||!('DecompressionStream' in window))return;var g=document.createElement('canvas').getContext('webgl2');if(!g)return;var x=g.getExtension('WEBGL_lose_context');x&&x.loseContext();h.dataset.live='';window.__late=setTimeout(function(){h.removeAttribute('data-live');h.dataset.late='';dispatchEvent(new Event('dala:late'))},20000)}catch(e){}})()`

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" className={forum.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LIVE }} />
      </head>
      <body>{children}</body>
    </html>
  )
}

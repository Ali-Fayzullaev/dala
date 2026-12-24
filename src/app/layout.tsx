import type { Metadata, Viewport } from 'next'
import { Alumni_Sans, Forum, Piazzolla } from 'next/font/google'
import type { ReactNode } from 'react'
import { copy } from '@/content'
import './globals.css'

// по шрифту на стиль, после выбора останется один
const gouache = Piazzolla({ subsets: ['cyrillic', 'latin'], variable: '--font-1', display: 'swap', preload: false })
const poster = Alumni_Sans({ subsets: ['cyrillic', 'latin'], variable: '--font-2', display: 'swap', preload: false })
const steppe = Forum({ subsets: ['cyrillic', 'latin'], weight: '400', variable: '--font-3', display: 'swap', preload: false })

export const metadata: Metadata = { title: copy.name, description: copy.tagline.join(' ') }
export const viewport: Viewport = { themeColor: '#2b3a5c', colorScheme: 'dark' }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" className={`${gouache.variable} ${poster.variable} ${steppe.variable}`}>
      <body>{children}</body>
    </html>
  )
}

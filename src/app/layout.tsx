import type { Metadata, Viewport } from 'next'
import { Forum } from 'next/font/google'
import type { ReactNode } from 'react'
import { copy } from '@/content'
import './globals.css'

const forum = Forum({ subsets: ['cyrillic', 'latin'], weight: '400', variable: '--font', display: 'swap' })

export const metadata: Metadata = { title: copy.name, description: copy.tagline.join(' ') }
export const viewport: Viewport = { themeColor: '#2b3a5c', colorScheme: 'dark' }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" className={forum.variable}>
      <body>{children}</body>
    </html>
  )
}

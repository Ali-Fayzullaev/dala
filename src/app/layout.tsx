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
export const viewport: Viewport = { themeColor: '#2b3a5c', colorScheme: 'dark' }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" className={forum.variable}>
      <body>{children}</body>
    </html>
  )
}

import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Wafer Dashboard — Class Yield · Sort Yield · Bin Analysis',
  description:
    'SDS/SDT/SDE probe Actuals plus Class/GDR wafer-map commonality and hardware analysis',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  )
}

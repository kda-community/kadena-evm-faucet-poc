import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Kadena EVM Faucet',
  description: 'Request test tokens for Kadena EVM chains',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
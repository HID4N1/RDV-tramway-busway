import type { ReactNode } from 'react'
import Link from 'next/link'

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div>
      <header>
        <Link href="/">Retour à l’accueil</Link>
      </header>
      {children}
    </div>
  )
}

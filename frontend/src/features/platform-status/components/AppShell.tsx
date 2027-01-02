import type { ReactNode } from 'react'
import { tx } from '../../../shared/i18n/i18n.tsx'

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas text-ink md:grid md:grid-cols-[240px_1fr]">
      <aside className="bg-navy text-white">
        <div className="border-b border-white/10 px-5 py-5">
          <p className="text-lg font-semibold tracking-wide">{'ISONET'}</p>
          <p className="mt-1 text-xs text-white/70">{tx('Corporación ISONET')}</p>
        </div>
        <nav aria-label={tx('Principal')} className="px-3 py-4">
          <a
            href="/"
            aria-current="page"
            className="block rounded-md bg-white/10 px-3 py-2 text-sm font-medium"
          >
            {tx('Estado de la plataforma')}
          </a>
        </nav>
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="flex items-center justify-between border-b border-navy/10 bg-white px-5 py-4">
          <p className="text-sm font-medium text-navy">{tx('Plataforma empresarial')}</p>
          <p className="text-xs text-muted">{tx('Sesión pendiente de implementación')}</p>
        </header>
        <main className="px-5 py-6">{children}</main>
      </div>
    </div>
  )
}

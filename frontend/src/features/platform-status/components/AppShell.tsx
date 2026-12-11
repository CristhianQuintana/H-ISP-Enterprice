import type { ReactNode } from 'react'

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas text-ink md:grid md:grid-cols-[240px_1fr]">
      <aside className="bg-navy text-white">
        <div className="border-b border-white/10 px-5 py-5">
          <p className="text-lg font-semibold tracking-wide">H-ISP</p>
          <p className="mt-1 text-xs text-white/70">Corporación ISONET</p>
        </div>
        <nav aria-label="Principal" className="px-3 py-4">
          <a
            href="/"
            aria-current="page"
            className="block rounded-md bg-white/10 px-3 py-2 text-sm font-medium"
          >
            Estado de la plataforma
          </a>
        </nav>
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="flex items-center justify-between border-b border-navy/10 bg-white px-5 py-4">
          <p className="text-sm font-medium text-navy">Plataforma empresarial</p>
          <p className="text-xs text-muted">Sesión pendiente de implementación</p>
        </header>
        <main className="px-5 py-6">{children}</main>
      </div>
    </div>
  )
}

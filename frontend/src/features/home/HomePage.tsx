import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useSession, type SessionState } from '../session/session.tsx'
import { categoryLabel, navigationCards } from '../shell/navigation.ts'
import { NavIcon } from '../shell/nav-icons.tsx'
import { Workspace } from '../shell/Workspace.tsx'

export function HomePage() {
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const [query, setQuery] = useState('')
  const cards = useMemo(() => (session ? navigationCards(session.permissions) : []), [session])
  const normalized = query.trim().toLocaleLowerCase('es')
  const visible = normalized
    ? cards.filter((card) => `${card.label} ${card.group} ${card.description}`.toLocaleLowerCase('es').includes(normalized))
    : cards
  const suggestions = cards.slice(0, 6)

  function search(event: FormEvent) {
    event.preventDefault()
    setQuery(query.trim())
  }

  return (
    <Workspace title="Inicio">
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center pt-4 md:pt-8">
        <header className="max-w-3xl text-center">
          <h2 className="text-[26px] font-semibold text-navy">Bienvenido, {session?.user.firstName ?? 'usuario'}</h2>
          <p className="mx-auto mt-3 max-w-2xl text-[15px] leading-6 text-muted">
            Centro de gestión empresarial de Corporación ISONET. Accede a las herramientas y áreas de trabajo habilitadas para tu cuenta.
          </p>
          {session ? <p className="mt-3 text-[13px] text-muted">{contextLine(session)}</p> : null}
        </header>
        <form className="mt-8 w-[min(100%,72%)] min-w-0" onSubmit={search}>
          <label className="sr-only" htmlFor="module-search">Buscar módulos</label>
          <div className="flex h-[52px] items-center rounded-full border border-[#D5DEE8] bg-white pr-1.5 pl-4 shadow-sm">
            <SearchIcon />
            <input
              id="module-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="¿Qué deseas gestionar?"
              className="h-full min-w-0 flex-1 bg-transparent px-3 text-[15px] text-navy outline-none"
            />
            <button type="submit" className="h-10 shrink-0 rounded-full bg-tech px-5 text-[14px] font-semibold text-white">
              Buscar
            </button>
          </div>
        </form>
        {suggestions.length > 0 ? (
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {suggestions.map((card) => (
              <button
                key={card.key}
                type="button"
                className="rounded-full border border-[#D5DEE8] bg-white px-3 py-1 text-[13px] text-navy hover:border-tech"
                onClick={() => setQuery(card.label)}
              >
                {card.label}
              </button>
            ))}
          </div>
        ) : null}
        <div className="mt-10 flex w-full flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-[22px] font-semibold text-navy">¿Qué deseas gestionar?</h3>
            <p className="mt-1 text-[14px] text-muted">Selecciona un módulo autorizado para acceder a sus opciones.</p>
          </div>
          <p className="text-[13px] font-semibold text-muted">
            {normalized ? `${visible.length} coincidencias` : `${cards.length} módulos disponibles`}
          </p>
        </div>
        {visible.length === 0 ? (
          <p className="mt-8 w-full rounded-2xl border border-dashed border-[#D5DEE8] bg-white px-6 py-10 text-center text-sm text-muted">
            No hay coincidencias entre los módulos habilitados.
          </p>
        ) : (
          <div className="mt-6 grid w-full grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((card) => (
              <Link
                key={card.key}
                to={card.to}
                className="group flex min-h-56 flex-col rounded-2xl border border-[#E3EAF1] bg-white p-5 shadow-[0_1px_2px_rgba(16,36,58,0.04)] transition duration-200 hover:-translate-y-0.5 hover:shadow-md"
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#E7F1FA] text-tech transition group-hover:bg-[#D7E8F6]">
                    <NavIcon name={card.icon} className="h-7 w-7" />
                  </span>
                  <span className="text-[11px] font-semibold tracking-wide text-muted uppercase">{categoryLabel(card.group)}</span>
                </span>
                <span className="mt-4 line-clamp-2 text-[18px] leading-6 font-semibold text-navy">{card.label}</span>
                <span className="mt-2 line-clamp-3 text-[14px] leading-5 text-muted">{card.description}</span>
                <span className="mt-auto flex items-center justify-between border-t border-[#EEF2F6] pt-3 text-[13px] font-semibold text-tech">
                  Abrir módulo
                  <ArrowIcon />
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </Workspace>
  )
}

function contextLine(session: SessionState): string {
  const consolidated = session.roles.some((role) => role.code === 'general_administrator')
  const active = session.companies.find((company) => company.companyId === session.activeCompanyId)
  const context = consolidated ? 'Todas las empresas (consolidado)' : (active?.legalName ?? 'Empresa asignada')
  const profile = session.roles.find((role) => role.code === 'general_administrator')?.name
    ?? session.roles.find((role) => role.companyId === session.activeCompanyId)?.name
    ?? session.roles[0]?.name
    ?? 'Usuario'
  return `Contexto activo: ${context} · Perfil: ${profile}`
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 shrink-0 text-muted">
      <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="1.75" />
      <path d="M20 20l-3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  )
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4">
      <path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

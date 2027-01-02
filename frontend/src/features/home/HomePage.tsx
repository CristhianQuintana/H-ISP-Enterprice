import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { accountName } from '../session/account-label.ts'
import { useSession } from '../session/session.tsx'
import { categoryLabel, navigationCards } from '../shell/navigation.ts'
import { NavIcon } from '../shell/nav-icons.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import { useI18n } from '../../shared/i18n/i18n.tsx'

export function HomePage() {
  const { load } = useSession()
  const { t, locale } = useI18n()
  const session = load.phase === 'ready' ? load.session : null
  const [query, setQuery] = useState('')
  const cards = useMemo(() => (session ? navigationCards(session.permissions) : []), [session, locale])
  const normalized = query.trim().toLocaleLowerCase(locale === 'en' ? 'en' : 'es')
  const visible = normalized
    ? cards.filter((card) => `${card.label} ${card.group} ${card.description}`.toLocaleLowerCase('es').includes(normalized))
    : cards
  const suggestions = cards.slice(0, 6)

  function search(event: FormEvent) {
    event.preventDefault()
    setQuery(query.trim())
  }

  return (
    <Workspace title={t('home.title')}>
      <HomeMotion />
      <div className="flex w-full min-w-0 flex-col items-center">
        <section className="relative w-full overflow-hidden rounded-2xl border border-[#D5DEE8] bg-[#F8FBFE] shadow-[0_10px_28px_rgba(16,36,58,0.06)]">
          <div className="absolute inset-x-0 top-0 h-[3px] bg-tech" aria-hidden="true" />
          <div className="home-shape-a pointer-events-none absolute -top-12 -right-8 h-40 w-40 rounded-full bg-[#E7F1FA]/80" aria-hidden="true" />
          <div className="home-shape-b pointer-events-none absolute right-16 -bottom-10 h-24 w-24 rounded-full border border-[#D5E4F2]" aria-hidden="true" />
          <div className="home-shape-c pointer-events-none absolute top-7 right-36 hidden h-9 w-9 rounded-md border border-[#D7E6F3] sm:block" aria-hidden="true" />
          <div className="home-shape-a pointer-events-none absolute -top-10 -left-10 h-36 w-36 rounded-full bg-[#E7F1FA]/80 [animation-delay:-3s]" aria-hidden="true" />
          <div className="home-shape-b pointer-events-none absolute -bottom-10 left-14 h-24 w-24 rounded-full border border-[#D5E4F2] [animation-delay:-4s]" aria-hidden="true" />
          <div className="home-shape-c pointer-events-none absolute top-8 left-32 hidden h-9 w-9 rounded-md border border-[#D7E6F3] [animation-delay:-2s] sm:block" aria-hidden="true" />
          <div className="relative px-6 py-8 text-center sm:px-8 md:px-12 md:py-10">
            <WelcomeTitle name={session ? accountName(session) : 'usuario'} />
            <p className="mx-auto mt-3 max-w-2xl text-[15px] leading-7 font-normal text-[#5C7086]">
              {t('home.lead')}
            </p>
            <form className="mx-auto mt-7 w-[min(100%,72%)] min-w-0" onSubmit={search}>
              <label className="sr-only" htmlFor="module-search">{t('home.search')}</label>
              <div className="flex h-[52px] items-center rounded-full border border-[#D5DEE8] bg-white pr-1.5 pl-4 shadow-sm">
                <SearchIcon />
                <input
                  id="module-search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t('home.searchPlaceholder')}
                  className="h-full min-w-0 flex-1 bg-transparent px-3 text-[15px] text-navy outline-none"
                />
                <button type="submit" className="h-10 shrink-0 rounded-full bg-tech px-5 text-[14px] font-semibold text-white">
                  {t('common.search')}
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
          </div>
        </section>
        <div className="mt-10 flex w-full flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-[1.5rem] leading-tight font-bold tracking-[-0.02em] text-navy">{t('home.heading')}</h3>
            <p className="mt-1 text-[15px] leading-6 font-normal text-[#5C7086]">{t('home.headingLead')}</p>
          </div>
          <p className="text-[13px] font-medium text-[#6A7E93]">
            {normalized ? t('home.matches', { count: visible.length }) : t('home.available', { count: cards.length })}
          </p>
        </div>
        {visible.length === 0 ? (
          <p className="mt-8 w-full rounded-2xl border border-dashed border-[#D5DEE8] bg-white px-6 py-10 text-center text-sm text-muted">
            {t('home.empty')}
          </p>
        ) : (
          <div className="mt-6 grid w-full auto-rows-fr grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {visible.map((card) => (
              <Link
                key={card.key}
                to={card.to}
                className="group relative flex h-full min-h-56 flex-col overflow-hidden rounded-xl border border-[#D5DEE8] bg-white p-5 shadow-[0_1px_2px_rgba(16,36,58,0.05)] transition-[transform,box-shadow,border-color,color] duration-200 ease-out outline-none hover:-translate-y-[3px] hover:border-[#B9C8D6] hover:shadow-[0_10px_22px_rgba(16,36,58,0.08)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tech motion-reduce:transition-none motion-reduce:hover:translate-y-0"
              >
                <span className="absolute inset-y-0 left-0 w-[3px] bg-tech" aria-hidden="true" />
                <span className="flex items-start justify-between gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#E8F3FB] text-tech transition-colors duration-200 group-hover:text-[#0874B5] motion-reduce:transition-none">
                    <NavIcon name={card.icon} className="h-5 w-5" />
                  </span>
                  <span className="pt-1 text-[11px] leading-4 font-medium tracking-[0.14em] text-[#7B8DA0] uppercase">{categoryLabel(card.group)}</span>
                </span>
                <span className="mt-4 line-clamp-2 text-[1.375rem] leading-7 font-extrabold tracking-[-0.03em] text-navy">{card.label}</span>
                <span className="mt-2 line-clamp-3 text-[14px] leading-6 font-normal text-[#5C7086]">{card.description}</span>
                <span className="mt-auto flex items-center justify-between border-t border-[#E6EDF3] pt-3 text-[13px] leading-5 font-semibold text-tech transition-colors duration-200 group-hover:text-[#0874B5] motion-reduce:transition-none">
                  {t('home.open')}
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

function WelcomeTitle({ name }: { name: string }) {
  const typed = useTypedName(name)
  const { t } = useI18n()
  return (
    <h2 className="mx-auto max-w-4xl text-[clamp(1.85rem,4.2vw,2.75rem)] leading-[1.05] font-extrabold tracking-[-0.045em] break-words text-navy">
      {t('home.welcome')}, <span className="sr-only">{name}</span>
      <span aria-hidden="true" className="text-tech">{typed}<span className="home-caret" /></span>
    </h2>
  )
}

function useTypedName(name: string) {
  const [count, setCount] = useState(() => (prefersReducedMotion() ? name.length : 0))
  useEffect(() => {
    if (prefersReducedMotion() || name.length === 0) {
      setCount(name.length)
      return
    }
    let timeout = 0
    const step = Math.max(45, Math.floor(Math.min(2200, 2400) / name.length))
    const start = () => {
      window.clearTimeout(timeout)
      let index = 0
      setCount(0)
      const tick = () => {
        index += 1
        setCount(Math.min(index, name.length))
        if (index < name.length) timeout = window.setTimeout(tick, step)
      }
      timeout = window.setTimeout(tick, 180)
    }
    start()
    const loop = window.setInterval(start, 6000)
    return () => {
      window.clearTimeout(timeout)
      window.clearInterval(loop)
    }
  }, [name])
  return name.slice(0, count)
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 shrink-0 text-muted">
      <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="1.75" />
      <path d="M20 20l-3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  )
}

function HomeMotion() {
  return (
    <style>{`
      .home-shape-a { animation: home-drift-a 8.5s ease-in-out infinite; }
      .home-shape-b { animation: home-drift-b 10.5s ease-in-out infinite; }
      .home-shape-c { animation: home-drift-c 9s ease-in-out infinite; }
      .home-caret {
        display: inline-block;
        width: 2px;
        height: 0.78em;
        margin-left: 2px;
        vertical-align: -0.06em;
        background: #0c5d9a;
        animation: home-caret 1s steps(1) infinite;
      }
      @keyframes home-drift-a {
        0%, 100% { transform: translate3d(0, 0, 0); }
        50% { transform: translate3d(-12px, 8px, 0); }
      }
      @keyframes home-drift-b {
        0%, 100% { transform: translate3d(0, 0, 0); }
        50% { transform: translate3d(8px, -12px, 0); }
      }
      @keyframes home-drift-c {
        0%, 100% { transform: translate3d(0, 0, 0) rotate(12deg); }
        50% { transform: translate3d(-6px, 8px, 0) rotate(20deg); }
      }
      @keyframes home-caret {
        50% { opacity: 0; }
      }
      @media (prefers-reduced-motion: reduce) {
        .home-shape-a, .home-shape-b, .home-shape-c, .home-caret { animation: none; }
        .home-caret { display: none; }
      }
    `}</style>
  )
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4">
      <path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

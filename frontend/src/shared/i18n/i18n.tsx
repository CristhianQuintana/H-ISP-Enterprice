import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { en } from './en.ts'
import { es } from './es.ts'
import { enPhrases } from './phrases.ts'
import type { Locale, MessageCatalog } from './types.ts'

const STORAGE_KEY = 'hisp.language'
const catalogs: Record<Locale, MessageCatalog> = { es, en }

type I18nContextValue = {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: (key: string, vars?: Record<string, string | number | undefined>) => string
  tx: (spanish: string, vars?: Record<string, string | number | undefined>) => string
}

const I18nContext = createContext<I18nContextValue | null>(null)

let currentLocale: Locale = readStoredLocale()
const listeners = new Set<() => void>()

function isLocale(value: string | null | undefined): value is Locale {
  return value === 'es' || value === 'en'
}

function readStoredLocale(): Locale {
  if (typeof localStorage === 'undefined')
  return 'es'
  const stored = localStorage.getItem(STORAGE_KEY)
  return isLocale(stored) ? stored : 'es'
}

function interpolate(template: string, vars?: Record<string, string | number | undefined>): string {
  if (!vars)
  return template
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? ''))
}

export function getLocale(): Locale {
  return currentLocale
}

export function setLocale(locale: string): void {
  const next = isLocale(locale) ? locale : 'es'
  currentLocale = next
  if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, next)
  if (typeof document !== 'undefined') document.documentElement.lang = next
  listeners.forEach((listener) => listener())
}

export function t(key: string, vars?: Record<string, string | number | undefined>): string {
  const catalog = catalogs[currentLocale]
  const fallback = catalogs.es[key] ?? key
  return interpolate(catalog[key] ?? fallback, vars)
}

export function tx(spanish: string, vars?: Record<string, string | number | undefined>): string {
  if (currentLocale === 'es')
  return interpolate(spanish, vars)
  return interpolate(enPhrases[spanish] ?? spanish, vars)
}

export function translateApiMessage(code: string, message: string): string {
  if (code === 'FORBIDDEN')
  return t('error.forbidden')
  if (code === 'ACCOUNT_INACTIVE')
  return t('error.inactive')
  return tx(message)
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(currentLocale)

  useEffect(() => {
    const sync = () => setLocaleState(currentLocale)
    listeners.add(sync)
    setLocale(currentLocale)
    return () => {
      listeners.delete(sync)
    }
  }, [])

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      setLocale,
      t,
      tx,
    }),
    [locale],
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nContextValue {
  const value = useContext(I18nContext)
  if (!value) {
    return { locale: currentLocale, setLocale, t, tx }
  }
  return value
}

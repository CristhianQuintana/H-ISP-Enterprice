import { setLocale } from './i18n/i18n.tsx'

let timezone = 'America/Lima'
let language = 'es'

export function setPlatformPreferences(next: { timezone?: string; language?: string }) {
  if (next.timezone) timezone = next.timezone
  if (next.language) {
    language = next.language
    const stored = typeof localStorage === 'undefined' ? null : localStorage.getItem('hisp.language')
    if (stored !== 'es' && stored !== 'en') {
      setLocale(next.language)
    }
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = language === 'es' ? 'es' : language
  }
}

export function platformTimeZone(): string {
  return timezone
}

export function platformLocale(): string {
  return language === 'es' ? 'es-PE' : language
}

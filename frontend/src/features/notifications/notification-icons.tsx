import type { ReactNode } from 'react'

const PATHS: Record<string, ReactNode> = {
  payment: (
    <>
      <rect x="3" y="6" width="18" height="14" rx="3" />
      <path d="M3 9V7a2 2 0 0 1 2-2h13M16 14h5" />
    </>
  ),
  billing: (
    <>
      <path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10zM13 3v7h7" />
      <path d="M12 13v3M12 18h.01" />
    </>
  ),
  customer: (
    <>
      <path d="M16 20v-1.5a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4V20" />
      <circle cx="10" cy="7" r="3.5" />
      <path d="M19 8v6M16 11h6" />
    </>
  ),
  work_order: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4h6v3H9z" />
      <path d="m8.5 14 2.2 2.2 4.8-5" />
    </>
  ),
  support: (
    <path d="M14.5 6.5a4.5 4.5 0 0 0-5.8 5.8L3.5 17.5a2.1 2.1 0 0 0 3 3l5.2-5.2a4.5 4.5 0 0 0 5.8-5.8l-2.7 2.7-3-3z" />
  ),
  supplier: (
    <>
      <path d="M4 21V5l8-2v18M12 8h8v13M2 21h20" />
      <path d="m15 15 2 2 4-4" />
    </>
  ),
  contract: (
    <>
      <path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10zM13 3v7h7" />
      <path d="M8 14h8M8 17h8" />
    </>
  ),
  warehouse: (
    <>
      <path d="m12 3 9 5v9l-9 5-9-5V8zM3.5 8.5l8.5 5 8.5-5M12 13.5V22" />
      <path d="M12 5v3M12 10h.01" />
    </>
  ),
  security: (
    <>
      <path d="M12 3 5 6v6c0 5 3.2 7.8 7 9 3.8-1.2 7-4 7-9V6z" />
      <path d="M9.5 12.2 11.2 14l3.6-4" />
    </>
  ),
  system: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21h4" />
    </>
  ),
}

const TONE: Record<string, string> = {
  payment: 'amber',
  billing: 'amber',
  customer: 'blue',
  work_order: 'green',
  support: 'purple',
  supplier: 'green',
  contract: 'blue',
  warehouse: 'amber',
  security: 'purple',
  system: 'slate',
}

export function NotificationIcon({ category, compact = false }: { category: string; compact?: boolean }) {
  const tone = TONE[category] ?? 'slate'
  return (
    <span className={`notification-icon notification-icon-${tone}${compact ? ' is-compact' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 24 24">{PATHS[category] ?? PATHS.system}</svg>
    </span>
  )
}

export function BellGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="notification-bell-svg">
      <path d="M12 2.35c-.72 0-1.32.52-1.42 1.22l-.16 1.02A6.55 6.55 0 0 0 5.4 11.1v2.15c0 .78-.28 1.53-.82 2.12l-.86.94c-.5.55-.11 1.44.63 1.44h15.3c.74 0 1.13-.89.63-1.44l-.86-.94a3.05 3.05 0 0 1-.82-2.12V11.1A6.55 6.55 0 0 0 13.58 4.6l-.16-1.02A1.44 1.44 0 0 0 12 2.35Z" />
      <path d="M9.55 18.55a2.45 2.45 0 0 0 4.9 0h-4.9Z" />
    </svg>
  )
}

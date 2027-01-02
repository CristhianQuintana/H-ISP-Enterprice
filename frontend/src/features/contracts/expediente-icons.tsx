import type { ReactNode } from 'react'

function Svg({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  )
}

export function RouteMarkIcon() {
  return (
    <Svg>
      <circle cx="6" cy="6" r="2.2" />
      <circle cx="18" cy="12" r="2.2" />
      <circle cx="8" cy="18" r="2.2" />
      <path d="M8 7.4 16.2 11M16.2 13.2 9.6 16.6" />
    </Svg>
  )
}

export function CheckMarkIcon() {
  return (
    <Svg>
      <path d="M5 12.5 9.2 17 19 7.5" />
    </Svg>
  )
}

export function PersonIcon() {
  return (
    <Svg>
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5.5 19.2c.8-3.2 3.3-5 6.5-5s5.7 1.8 6.5 5" />
    </Svg>
  )
}

export function CalendarIcon() {
  return (
    <Svg>
      <rect x="4" y="5.5" width="16" height="14" rx="2" />
      <path d="M8 3.8v3.4M16 3.8v3.4M4 10h16" />
    </Svg>
  )
}

export function CalendarClockIcon() {
  return (
    <Svg>
      <rect x="3.5" y="5.5" width="13.5" height="13.5" rx="2" />
      <path d="M7 3.8v3.2M13.5 3.8v3.2M3.5 10h13.5" />
      <circle cx="17.2" cy="16.4" r="3.3" />
      <path d="M17.2 15.1v1.5l1.1.7" />
    </Svg>
  )
}

export function DurationIcon() {
  return (
    <Svg>
      <circle cx="12" cy="13" r="7" />
      <path d="M12 13V9.4M12 13l2.6 1.6M9.2 4.6h5.6" />
    </Svg>
  )
}

export function EmptyRouteIcon() {
  return (
    <Svg>
      <path d="M4 12h16" />
      <circle cx="7" cy="12" r="2" />
      <circle cx="17" cy="12" r="2" />
    </Svg>
  )
}

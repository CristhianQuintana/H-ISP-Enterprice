import type { ReactNode } from 'react'
import type { BlockType } from './types.ts'

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {children}
    </svg>
  )
}

export function LibraryMarkIcon() {
  return (
    <Svg>
      <rect x="3" y="3" width="7" height="7" rx="2" />
      <rect x="14" y="3" width="7" height="7" rx="2" />
      <rect x="3" y="14" width="7" height="7" rx="2" />
      <path d="M17.5 14v7M14 17.5h7" />
    </Svg>
  )
}

export function PlusIcon() {
  return (
    <Svg>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  )
}

export function StageConfigIcon() {
  return (
    <Svg>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21V5.5Z" />
      <path d="M4 6h16M8 10h8M8 14h5" />
    </Svg>
  )
}

export function SaveIcon() {
  return (
    <Svg>
      <path d="M5 4h12l3 3v13H4V4h1Z" />
      <path d="M8 4v6h8V4M8 20v-6h8v6" />
    </Svg>
  )
}

export function EmptyBlocksIcon() {
  return (
    <Svg>
      <path d="M5 4h14v16H5zM9 8h6M9 12h6M9 16h3" />
    </Svg>
  )
}

export function UserIcon() {
  return (
    <Svg>
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5.5 19.2a6.5 6.5 0 0 1 13 0" />
    </Svg>
  )
}

export function AdvanceIcon() {
  return (
    <Svg>
      <path d="M5 12h12" />
      <path d="m13 7 5 5-5 5" />
    </Svg>
  )
}

export function PreviewIcon() {
  return (
    <Svg>
      <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="2.6" />
    </Svg>
  )
}

export function PublishIcon() {
  return (
    <Svg>
      <path d="M12 3 19 6v5c0 4.5-3 7.8-7 10-4-2.2-7-5.5-7-10V6l7-3Z" />
      <path d="m8.5 12 2.2 2.2 4.8-5" />
    </Svg>
  )
}

export function ExpandPanelIcon() {
  return (
    <Svg>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21V5.5Z" />
      <path d="M4 6h16M8 10h8M8 14h5" />
    </Svg>
  )
}

export function BlockIcon({ type }: { type: BlockType }) {
  if (type === 'INSTRUCTIONS') {
    return (
      <Svg>
        <path d="M8 6h13M8 12h13M8 18h13" />
        <path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
      </Svg>
    )
  }
  if (type === 'DESCRIPTION') {
    return (
      <Svg>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 7.5h.01" />
      </Svg>
    )
  }
  if (type === 'PERSONNEL') {
    return (
      <Svg>
        <path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20" />
        <circle cx="10" cy="7.5" r="3.5" />
        <path d="M16 4.5a3.5 3.5 0 0 1 0 6.8M17 15h.5a3.5 3.5 0 0 1 3.5 3.5V20" />
      </Svg>
    )
  }
  if (type === 'DEADLINE') {
    return (
      <Svg>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3.5 2" />
      </Svg>
    )
  }
  if (type === 'FORM') {
    return (
      <Svg>
        <rect x="4" y="3" width="16" height="18" rx="2" />
        <path d="M8 8h8M8 12h8M8 16h5" />
      </Svg>
    )
  }
  if (type === 'CHECKLIST') {
    return (
      <Svg>
        <rect x="4" y="4" width="16" height="16" rx="3" />
        <path d="m8 12 2.5 2.5L16.5 9" />
      </Svg>
    )
  }
  if (type === 'APPROVAL') {
    return (
      <Svg>
        <path d="M12 3 19 6v5c0 4.5-3 7.8-7 10-4-2.2-7-5.5-7-10V6l7-3Z" />
        <path d="m8.5 12 2.2 2.2 4.8-5" />
      </Svg>
    )
  }
  if (type === 'NOTIFICATION') {
    return (
      <Svg>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m4 7 8 6 8-6" />
      </Svg>
    )
  }
  if (type === 'OBSERVATIONS') {
    return (
      <Svg>
        <path d="m4 20 4.5-1 10.8-10.8a2.1 2.1 0 0 0-3-3L5.5 16 4 20Z" />
        <path d="m14.8 6.2 3 3" />
      </Svg>
    )
  }
  return (
    <Svg>
      <path d="M12 15V3m0 0L7.5 7.5M12 3l4.5 4.5" />
      <path d="M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
    </Svg>
  )
}

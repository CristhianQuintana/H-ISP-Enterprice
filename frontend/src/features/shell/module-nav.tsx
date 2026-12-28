import './module-nav.css'

export function ModuleNav<T extends string>({
  label,
  value,
  items,
  accent,
  compact = false,
  onChange,
}: {
  label: string
  value: T
  items: Array<{ id: T; label: string }>
  accent?: string
  compact?: boolean
  onChange: (value: T) => void
}) {
  return (
    <nav
      className={`hisp-module-nav${compact ? ' compact' : ''}`}
      aria-label={label}
      role="tablist"
      style={accent ? { ['--nav-accent' as string]: accent } : undefined}
    >
      {items.map((item) => {
        const active = value === item.id
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            className={active ? 'active' : undefined}
            onClick={() => onChange(item.id)}
          >
            {item.label}
          </button>
        )
      })}
    </nav>
  )
}

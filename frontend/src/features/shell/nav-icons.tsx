export type NavIconName =
  | 'home'
  | 'dashboard'
  | 'customers'
  | 'services'
  | 'contracts'
  | 'staff'
  | 'workOrders'
  | 'warehouse'
  | 'network'
  | 'suppliers'
  | 'billing'
  | 'collections'
  | 'notifications'
  | 'integrations'
  | 'companies'
  | 'users'
  | 'mobile'
  | 'audit'
  | 'settings'
  | 'health'
  | 'logout'

export function NavIcon({ name, className = 'mt-0.5 h-5 w-5 shrink-0' }: { name: NavIconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <IconPath name={name} />
    </svg>
  )
}

function IconPath({ name }: { name: NavIconName }) {
  const common = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  }
  switch (name) {
    case 'home':
      return <path {...common} d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z" />
    case 'dashboard': return <path {...common} d="M4 4h7v7H4zm9 0h7v4h-7zM4 13h7v7H4zm9-3h7v10h-7z" />
    case 'customers': return <path {...common} d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm6.5-1.5a2.5 2.5 0 1 0 0-5M20 20v-1.2a3 3 0 0 0-2.2-2.9" />
    case 'services': return <path {...common} d="M12 3 4 7v10l8 4 8-4V7zm0 0v18M4 7l8 4 8-4" />
    case 'contracts': return <path {...common} d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm7 0v5h5M8 13h8M8 17h5" />
    case 'staff': return <path {...common} d="M12 12a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 12 12zm-6 9v-1.2A4.8 4.8 0 0 1 10.8 15h2.4A4.8 4.8 0 0 1 18 19.8V21" />
    case 'workOrders': return <path {...common} d="M8 4h8a1 1 0 0 1 1 1v15l-5-2.5L7 20V5a1 1 0 0 1 1-1zm1.5 5h5M9.5 12h5" />
    case 'warehouse': return <path {...common} d="M3 9.5 12 4l9 5.5V20H3zM8 20v-6h8v6" />
    case 'network': return <path {...common} d="M12 4a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM4.5 16a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm15 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM10.2 8.8 6.2 15.2M13.8 8.8l3.9 6.4M6.5 18h11" />
    case 'suppliers': return <path {...common} d="M3 7h11v8H3zm11 2h4l3 3v3h-7zM7 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm10 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z" />
    case 'billing': return <path {...common} d="M6 3h12v18l-2-1.2-2 1.2-2-1.2-2 1.2-2-1.2L6 21zm3 5h6M9 11h6M9 15h3" />
    case 'collections': return <path {...common} d="M4 7h16v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zm0 4h16M16 15h2" />
    case 'notifications': return <path {...common} d="M6 16h12l-1.2-2.1V10a4.8 4.8 0 0 0-9.6 0v3.9zM10 16a2 2 0 0 0 4 0" />
    case 'integrations': return <path {...common} d="M8 8.5 5.5 11A3.5 3.5 0 0 0 10 16l1.2-1.2M16 15.5 18.5 13A3.5 3.5 0 0 0 14 8l-1.2 1.2M9.5 14.5l5-5" />
    case 'companies': return <path {...common} d="M4 20V6l6-2v16M10 20V9h10v11M13 12h3M13 16h3" />
    case 'users': return <path {...common} d="M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm-5 9v-1.2A4 4 0 0 1 8 14.8h2a4 4 0 0 1 4 4V20m2.2-9.2 1.3 1.3 2.5-2.8" />
    case 'mobile': return <path {...common} d="M9 3h6a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm3 15h.01" />
    case 'audit': return <path {...common} d="M12 3 5 6v6c0 4.2 2.8 7.2 7 8.5 4.2-1.3 7-4.3 7-8.5V6zm-1.2 9.2 3.4-3.4" />
    case 'settings': return <path {...common} d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM4.8 12h1.6M17.6 12h1.6M12 4.8v1.6M12 17.6v1.6M6.7 6.7l1.1 1.1M16.2 16.2l1.1 1.1M17.3 6.7l-1.1 1.1M7.8 16.2l-1.1 1.1" />
    case 'health': return <path {...common} d="M3 12h4l2-5 4 10 2-5h6" />
    case 'logout': return <path {...common} d="M10 7V5a1 1 0 0 1 1-1h8v16h-8a1 1 0 0 1-1-1v-2M4 12h10M11 9l3 3-3 3" />
  }
}

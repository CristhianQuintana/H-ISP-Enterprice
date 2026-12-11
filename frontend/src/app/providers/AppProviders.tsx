import type { ReactNode } from 'react'
import { AppRouter } from '../router/AppRouter.tsx'

export function AppProviders({ children }: { children?: ReactNode }) {
  return children ?? <AppRouter />
}

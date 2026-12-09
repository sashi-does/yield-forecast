import type { ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { PageLoader } from '@/components/ui/States'
import { useAuth } from '@/context/AuthContext'
import type { UserRole } from '@/types/api'

/**
 * Guards the app. Anonymous visitors to `/` see the public landing page;
 * any other protected URL redirects to login (remembering where they were going).
 */
export function ProtectedRoute({ landing }: { landing?: ReactNode }) {
  const { status, signedOut } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <PageLoader label="Restoring your session…" />
  if (status === 'anonymous') {
    if (landing && location.pathname === '/') return <>{landing}</>
    if (signedOut) return <Navigate to="/" replace />
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
  }
  return <Outlet />
}

export function PublicOnlyRoute() {
  const { status } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <PageLoader />
  if (status === 'authenticated') {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from && from !== '/login' ? from : '/'} replace />
  }
  return <Outlet />
}

/** Renders nested routes only for the given roles; everyone else goes to the dashboard. */
export function RoleRoute({ roles }: { roles: UserRole[] }) {
  const { hasRole } = useAuth()
  return hasRole(...roles) ? <Outlet /> : <Navigate to="/" replace />
}

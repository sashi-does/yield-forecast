import {
  AlertTriangle,
  ClipboardCheck,
  FileSearch,
  History,
  LayoutGrid,
  Map as MapIcon,
  RefreshCw,
  Settings,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { NavCounts, UserRole } from '@/types/api'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  badge?: (c: NavCounts) => number
  badgeTone?: 'high' | 'brand'
  /** Only shown to these roles (all roles when omitted). */
  roles?: UserRole[]
}

export const NAV_SECTIONS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Main',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutGrid },
      { to: '/fields', label: 'Fields', icon: MapIcon },
      { to: '/alerts', label: 'Alerts & Priorities', icon: AlertTriangle, badge: (c) => c.new_alerts, badgeTone: 'high' },
      { to: '/investigations', label: 'Field Investigation', icon: FileSearch, badge: (c) => c.open_investigations },
      { to: '/reviews', label: 'Agronomist Review', icon: ClipboardCheck, badge: (c) => c.pending_reviews, badgeTone: 'brand' },
      { to: '/decisions', label: 'Decision History', icon: History },
    ],
  },
  {
    label: 'System',
    items: [
      { to: '/users', label: 'Users', icon: Users, roles: ['admin'] },
      { to: '/data-sync', label: 'Data Sync', icon: RefreshCw, roles: ['admin'] },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
]

export const ALL_NAV = NAV_SECTIONS.flatMap((s) => s.items)

export function navItemFor(pathname: string): NavItem | undefined {
  if (pathname === '/') return ALL_NAV[0]
  return ALL_NAV.filter((n) => n.to !== '/').find((n) => pathname === n.to || pathname.startsWith(`${n.to}/`))
}
